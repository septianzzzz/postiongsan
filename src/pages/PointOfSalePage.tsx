import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Search, Trash2 } from 'lucide-react';
import type {
  Category,
  Customer,
  EventRecord,
  GlobalSettings,
  MenuItem,
  Order,
  OrderType,
  PackageItem,
  PackageRecord,
  PaymentMethod,
  TableRecord,
} from '../types';
import { formatRupiah, getCurrentTime, getTodayIso } from '../utils/format';
import { SYSTEM_CODE_PREFIXES, generateUniqueOrderCode } from '../utils/codeGenerator';
import {
  getTableOccupancy,
  normalizeTableNumber,
  sortTablesNaturally,
} from '../utils/tableStatus';
import { MenuImage } from '../components/MenuImage';
import { CustomerAutocomplete } from '../components/CustomerAutocomplete';
import { useDialog } from '../components/ConfirmDialog';

interface CatalogItem {
  key: string;
  id: string;
  itemType: 'menu' | 'paket';
  code: string;
  name: string;
  categoryLabel: string;
  price: number;
  imageUrl?: string;
  available: boolean;
  pax?: number;
  packageItems?: PackageItem[];
  subtitle?: string;
}

interface CartEntry {
  item: CatalogItem;
  qty: number;
  note: string;
}

interface PointOfSalePageProps {
  categories: Category[];
  menuItems: MenuItem[];
  packages: PackageRecord[];
  events: EventRecord[];
  customers: Customer[];
  tables: TableRecord[];
  orders: Order[];
  lastOrderSeq?: number;
  settings: GlobalSettings;
  cashierName: string;
  onCreateOrder: (order: Order) => void;
  onOpenReceipt: (order: Order) => void;
  onOpenTableSettings?: () => void;
}

const PAYMENT_METHODS: PaymentMethod[] = ['Tunai', 'QRIS', 'Transfer Bank', 'Kartu Debit'];
const PAKET_TAB_KEY = '__paket__';

export function PointOfSalePage({
  categories,
  menuItems,
  packages,
  events,
  customers,
  tables,
  orders,
  lastOrderSeq = 0,
  settings,
  cashierName,
  onCreateOrder,
  onOpenReceipt,
  onOpenTableSettings,
}: PointOfSalePageProps) {
  const { confirm } = useDialog();
  const activeCategories = useMemo(
    () => categories.filter((c) => c.active).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartEntry[]>([]);

  // Formulir Point of Sale
  const [orderType, setOrderType] = useState<OrderType>(settings.defaultOrderType);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [pickupNote, setPickupNote] = useState('');
  const [eventId, setEventId] = useState('');
  const [discountInput, setDiscountInput] = useState('0');
  const availablePaymentMethods = useMemo(
    () =>
      settings.enabledPaymentMethods.length > 0
        ? settings.enabledPaymentMethods
        : PAYMENT_METHODS,
    [settings.enabledPaymentMethods],
  );

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(availablePaymentMethods[0]);
  const [amountPaidInput, setAmountPaidInput] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [posError, setPosError] = useState('');

  useEffect(() => {
    if (!availablePaymentMethods.includes(paymentMethod)) {
      setPaymentMethod(availablePaymentMethods[0]);
    }
  }, [availablePaymentMethods, paymentMethod]);

  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const activeTableOptions = useMemo(
    () =>
      sortTablesNaturally(tables.filter((t) => t.active)).map((table) => ({
        table,
        occupancy: getTableOccupancy(table, orders, nowMs),
      })),
    [tables, orders, nowMs],
  );

  const availableTableCount = activeTableOptions.filter((x) => !x.occupancy.unavailable).length;
  const unavailableTableCount = activeTableOptions.length - availableTableCount;

  // Jika meja yang sedang dipilih tiba-tiba berstatus dipesan/reservasi (misal dari kasir lain), kosongkan pilihan
  useEffect(() => {
    if (!tableNumber || activeTableOptions.length === 0) return;
    const matched = activeTableOptions.find(
      (x) => normalizeTableNumber(x.table.number) === normalizeTableNumber(tableNumber),
    );
    if (matched && matched.occupancy.unavailable) {
      setTableNumber('');
    }
  }, [activeTableOptions, tableNumber]);

  const filteredItems = useMemo<CatalogItem[]>(() => {
    const query = searchQuery.trim().toLowerCase();
    const sortCatalog = (list: CatalogItem[]) =>
      list.sort((a, b) => {
        if (settings.defaultMenuSort === 'price_asc') return a.price - b.price;
        if (settings.defaultMenuSort === 'price_desc') return b.price - a.price;
        return a.name.localeCompare(b.name, 'id');
      });

    const mappedPackages: CatalogItem[] = packages
      .filter((pkg) => {
        if (!settings.showUnavailableInPos && !pkg.available) return false;
        if (selectedCategory !== 'all' && selectedCategory !== PAKET_TAB_KEY) return false;
        if (query) {
          const itemsText = pkg.items.map((it) => it.name).join(' ');
          const hay = `${pkg.name} ${pkg.code} ${itemsText}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .map((pkg) => {
        const safePax = Math.max(1, pkg.pax || 1);
        const contentsSummary =
          pkg.items.length > 0
            ? pkg.items.map((it) => `${it.qty}× ${it.name}`).join(', ')
            : pkg.description || undefined;
        return {
          key: `paket:${pkg.id}`,
          id: pkg.id,
          itemType: 'paket' as const,
          code: pkg.code,
          name: pkg.name,
          categoryLabel: `Paket · ${safePax} orang`,
          price: pkg.price,
          imageUrl: pkg.imageUrl,
          available: pkg.available,
          pax: safePax,
          packageItems: pkg.items.map((it) => ({
            menuItemId: it.menuItemId,
            name: it.name,
            qty: Math.max(1, it.qty || 1),
          })),
          subtitle: contentsSummary,
        };
      });

    if (selectedCategory === PAKET_TAB_KEY) {
      return sortCatalog(mappedPackages);
    }

    const mappedMenus: CatalogItem[] = menuItems
      .filter((item) => {
        if (!settings.showUnavailableInPos && !item.available) return false;
        const cat = categories.find((c) => c.id === item.categoryId);
        if (cat && !cat.active) return false;
        if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) return false;
        if (
          query &&
          !item.name.toLowerCase().includes(query) &&
          !item.code.toLowerCase().includes(query)
        ) {
          return false;
        }
        return true;
      })
      .map((item) => ({
        key: `menu:${item.id}`,
        id: item.id,
        itemType: 'menu',
        code: item.code,
        name: item.name,
        categoryLabel: categoryMap[item.categoryId] || 'Umum',
        price: item.price,
        imageUrl: item.imageUrl,
        available: item.available,
      }));

    if (selectedCategory === 'all') {
      return [...sortCatalog(mappedMenus), ...sortCatalog(mappedPackages)];
    }

    return sortCatalog(mappedMenus);
  }, [
    menuItems,
    packages,
    categories,
    categoryMap,
    selectedCategory,
    searchQuery,
    settings.showUnavailableInPos,
    settings.defaultMenuSort,
  ]);

  const addToCart = (item: CatalogItem) => {
    if (!item.available) return;
    setCart((prev) => {
      const existing = prev.find((entry) => entry.item.key === item.key);
      if (existing) {
        return prev.map((entry) =>
          entry.item.key === item.key ? { ...entry, qty: entry.qty + 1 } : entry,
        );
      }
      return [...prev, { item, qty: 1, note: '' }];
    });
  };

  const updateQty = (itemKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((entry) =>
          entry.item.key === itemKey ? { ...entry, qty: entry.qty + delta } : entry,
        )
        .filter((entry) => entry.qty > 0),
    );
  };

  const removeFromCart = (itemKey: string) => {
    setCart((prev) => prev.filter((entry) => entry.item.key !== itemKey));
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.item.price * entry.qty, 0),
    [cart],
  );
  const discount = settings.allowDiscountInPos
    ? Math.min(Math.max(0, Number(discountInput) || 0), subtotal)
    : 0;
  const taxable = subtotal - discount;
  const taxAmount = Math.round((taxable * settings.taxPercent) / 100);
  const serviceCharge =
    orderType === 'dine_in' ? Math.round((taxable * settings.serviceChargePercent) / 100) : 0;
  const grandTotal = taxable + taxAmount + serviceCharge;

  const amountPaidNum = Number(amountPaidInput) || 0;
  const changeAmount = paymentMethod === 'Tunai' && amountPaidInput ? amountPaidNum - grandTotal : 0;

  const resetForm = () => {
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setTableNumber('');
    setPickupNote('');
    setEventId('');
    setDiscountInput('0');
    setAmountPaidInput('');
    setOrderNote('');
    setOrderType(settings.defaultOrderType);
  };

  const handleRequestClearCart = async () => {
    const confirmed = await confirm({
      title: 'Kosongkan Keranjang POS?',
      message: 'Semua item pesanan dan isian formulir POS saat ini akan dihapus.',
      confirmLabel: 'Ya, Kosongkan',
      tone: 'warning',
    });
    if (confirmed) {
      resetForm();
      setPosError('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (orderType === 'dine_in' && settings.requireTableForDineIn && !tableNumber.trim()) {
      setPosError('Nomor meja wajib dipilih untuk pesanan Dine In.');
      return;
    }
    if (orderType === 'dine_in' && tableNumber.trim()) {
      const matched = activeTableOptions.find(
        (x) => normalizeTableNumber(x.table.number) === normalizeTableNumber(tableNumber),
      );
      if (matched && matched.occupancy.unavailable) {
        setPosError(
          `Meja "${matched.table.number}" sedang ${matched.occupancy.status} dan tidak dapat dipilih.`,
        );
        return;
      }
    }
    setPosError('');

    const activePrefix =
      settings.enableEventLinking && eventId
        ? SYSTEM_CODE_PREFIXES.eventOrder
        : SYSTEM_CODE_PREFIXES.posOrder;
    const code = generateUniqueOrderCode(activePrefix, orders, lastOrderSeq);
    const todayIso = getTodayIso();
    const newOrder: Order = {
      id: `ord-${Date.now()}`,
      code,
      source: 'pos',
      inputDate: todayIso,
      date: todayIso,
      time: getCurrentTime(),
      orderType,
      customerName: customerName.trim() || 'Pelanggan Umum',
      customerPhone: customerPhone.trim() || undefined,
      tableNumber: orderType === 'dine_in' ? tableNumber.trim() || 'Tanpa Meja' : undefined,
      pickupNote: orderType === 'take_away' ? pickupNote.trim() || undefined : undefined,
      eventId: settings.enableEventLinking ? eventId || undefined : undefined,
      items: cart.map((entry) => ({
        menuItemId: entry.item.id,
        itemType: entry.item.itemType,
        packageId: entry.item.itemType === 'paket' ? entry.item.id : undefined,
        packagePax: entry.item.itemType === 'paket' ? entry.item.pax : undefined,
        packageItems: entry.item.itemType === 'paket' ? entry.item.packageItems : undefined,
        name: entry.item.name,
        categoryName: entry.item.itemType === 'paket' ? 'Paket' : entry.item.categoryLabel,
        price: entry.item.price,
        qty: entry.qty,
        note: entry.note.trim() || undefined,
      })),
      subtotal,
      discount,
      taxAmount,
      serviceCharge,
      total: grandTotal,
      paymentMethod,
      amountPaid: paymentMethod === 'Tunai' ? (amountPaidInput ? amountPaidNum : grandTotal) : undefined,
      change: paymentMethod === 'Tunai' ? Math.max(0, changeAmount) : undefined,
      status: 'Selesai',
      cashierName,
      note: orderNote.trim() || undefined,
    };

    onCreateOrder(newOrder);
    resetForm();
    if (settings.autoPrintReceipt) {
      onOpenReceipt(newOrder);
    }
  };

  const getQtyInCart = (key: string) => cart.find((c) => c.item.key === key)?.qty ?? 0;

  return (
    <div className="flex flex-col md:flex-row gap-5 items-start">
      {/* Left Catalog Column */}
      <section className="flex-1 w-full space-y-4 min-w-0">
        {/* Search & Category Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama atau kode menu / paket..."
              className="w-full h-9 pl-10 pr-4 rounded-lg bg-white border border-[#E4E7EC] text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/15"
            />
          </div>
          <p className="text-[12.5px] text-[#6B7280] tabular-nums whitespace-nowrap">
            {filteredItems.length} item
          </p>
        </div>

        {/* Category Tabs */}
        <div
          role="tablist"
          aria-label="Filter kategori menu"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-[#0F5132] text-white'
                : 'bg-white border border-[#E4E7EC] text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827]'
            }`}
          >
            Semua
          </button>
          {packages.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === PAKET_TAB_KEY}
              onClick={() => setSelectedCategory(PAKET_TAB_KEY)}
              className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === PAKET_TAB_KEY
                  ? 'bg-[#0F5132] text-white'
                  : 'bg-white border border-[#E4E7EC] text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827]'
              }`}
            >
              Paket
            </button>
          )}
          {activeCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-[#0F5132] text-white'
                  : 'bg-white border border-[#E4E7EC] text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Compact Menu & Paket Grid */}
        {filteredItems.length === 0 ? (
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-10 text-center">
            <p className="text-[14.5px] font-medium text-[#111827]">Item tidak ditemukan</p>
            <p className="text-[13px] text-[#6B7280] mt-1">
              Ubah kata kunci pencarian atau pilih kategori lain.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
            {filteredItems.map((item) => {
              const qtyInCart = getQtyInCart(item.key);
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={!item.available}
                  onClick={() => addToCart(item)}
                  className={`group text-left bg-white border rounded-lg overflow-hidden transition-colors duration-150 flex flex-col ${
                    !item.available
                      ? 'border-[#E4E7EC] opacity-60 cursor-not-allowed'
                      : qtyInCart > 0
                      ? 'border-[#0F5132] bg-[#EBF3EE]/25 cursor-pointer'
                      : 'border-[#E4E7EC] hover:border-[#98B4A5] cursor-pointer'
                  }`}
                >
                  {settings.showPhotosInMenu && (
                    <div className="aspect-[16/10] w-full overflow-hidden bg-[#F2F4F7] border-b border-[#E4E7EC]">
                      <MenuImage
                        src={item.imageUrl}
                        alt={item.name}
                        categoryLabel={item.categoryLabel}
                        className="w-full h-full group-hover:scale-[1.03] transition-transform duration-200"
                      />
                    </div>
                  )}
                  <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <p
                        className={`text-[11px] truncate ${
                          item.itemType === 'paket'
                            ? 'text-[#0F5132] font-semibold'
                            : 'text-[#6B7280]'
                        }`}
                      >
                        {item.categoryLabel}
                      </p>
                      <h3 className="font-display text-[13px] font-semibold text-[#111827] mt-0.5 leading-snug line-clamp-2">
                        {item.name}
                      </h3>
                      {item.subtitle && (
                        <p className="text-[11px] text-[#6B7280] mt-0.5 line-clamp-1">
                          {item.subtitle}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1.5 pt-0.5">
                      <span className="font-mono text-[12.5px] font-semibold tabular-nums text-[#0F5132]">
                        {formatRupiah(item.price)}
                      </span>
                      {!item.available ? (
                        <span className="text-[11px] font-medium text-[#BE123C]">Habis</span>
                      ) : qtyInCart > 0 ? (
                        <span className="text-[11.5px] font-semibold tabular-nums text-[#0F5132]">
                          {qtyInCart}×
                        </span>
                      ) : (
                        <span className="text-[12px] font-medium text-[#6B7280] group-hover:text-[#0F5132]">
                          +
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Right Column: Formulir Point of Sale */}
      <aside className="w-full md:w-[320px] lg:w-[350px] xl:w-[370px] shrink-0 md:sticky md:top-20 min-w-0">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden flex flex-col"
        >
          <div className="px-4 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[15.5px] font-semibold text-[#111827]">
                Formulir Point of Sale
              </h2>
              <p className="text-[12.5px] text-[#6B7280] tabular-nums mt-0.5">
                Kode berikutnya:{' '}
                {generateUniqueOrderCode(
                  settings.enableEventLinking && eventId
                    ? SYSTEM_CODE_PREFIXES.eventOrder
                    : SYSTEM_CODE_PREFIXES.posOrder,
                  orders,
                  lastOrderSeq,
                )}
              </p>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => void handleRequestClearCart()}
                className="text-[12.5px] font-medium text-[#6B7280] hover:text-[#BE123C] transition-colors whitespace-nowrap cursor-pointer"
              >
                Kosongkan
              </button>
            )}
          </div>

          <div className="p-5 space-y-4">
            {posError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[12.5px] font-medium text-[#BE123C]"
              >
                {posError}
              </div>
            )}

            {/* Jenis Pesanan Dropdown */}
            <div>
              <label
                htmlFor="pos-order-type"
                className="block text-[13px] font-medium text-[#374151] mb-1.5"
              >
                Jenis Pesanan
              </label>
              <select
                id="pos-order-type"
                value={orderType}
                onChange={(e) => {
                  const next = e.target.value as OrderType;
                  setOrderType(next);
                  if (next !== 'dine_in') setTableNumber('');
                }}
                className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] font-medium text-[#111827] focus:border-[#0F5132] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/15 cursor-pointer"
              >
                <option value="dine_in">Dine In (Makan di Tempat)</option>
                <option value="take_away">Take Away (Bawa Pulang)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="pos-customer"
                  className="block text-[12.5px] font-medium text-[#4B5563] mb-1"
                >
                  Nama Pelanggan
                </label>
                <CustomerAutocomplete
                  id="pos-customer"
                  value={customerName}
                  customers={customers}
                  placeholder="Ketik nama pelanggan..."
                  inputClassName="w-full h-9 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                  onChange={(val) => {
                    setCustomerName(val);
                    setCustomerPhone('');
                  }}
                  onSelectCustomer={(customer) => {
                    setCustomerName(customer.name);
                    setCustomerPhone(customer.phone || '');
                  }}
                />
              </div>
              {orderType === 'dine_in' ? (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="pos-table"
                      className="block text-[12.5px] font-medium text-[#4B5563]"
                    >
                      Nomor Meja{' '}
                      {settings.requireTableForDineIn && <span className="text-[#BE123C]">*</span>}
                    </label>
                    {onOpenTableSettings && (
                      <button
                        type="button"
                        onClick={onOpenTableSettings}
                        className="text-[11.5px] font-medium text-[#0F5132] hover:underline cursor-pointer"
                      >
                        Atur Meja
                      </button>
                    )}
                  </div>
                  {activeTableOptions.length > 0 ? (
                    <>
                      <select
                        id="pos-table"
                        required={settings.requireTableForDineIn}
                        value={tableNumber}
                        onChange={(e) => {
                          setTableNumber(e.target.value);
                          if (posError) setPosError('');
                        }}
                        className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#D0D5DD] text-[13px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
                      >
                        <option value="">
                          {availableTableCount > 0
                            ? 'Pilih nomor meja...'
                            : 'Semua meja sedang terpakai'}
                        </option>
                        {activeTableOptions.map(({ table, occupancy }) => (
                          <option
                            key={table.id}
                            value={table.number}
                            disabled={occupancy.unavailable}
                          >
                            {occupancy.unavailable
                              ? `${table.number} — ${occupancy.label}`
                              : `${table.number} (${table.capacity} org)`}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-[#6B7280] mt-1 tabular-nums">
                        {availableTableCount} tersedia · {unavailableTableCount} terpakai
                      </p>
                    </>
                  ) : (
                    <>
                      <input
                        id="pos-table"
                        type="text"
                        required={settings.requireTableForDineIn}
                        value={tableNumber}
                        onChange={(e) => {
                          setTableNumber(e.target.value);
                          if (posError) setPosError('');
                        }}
                        placeholder="Contoh: Meja 04"
                        className="w-full h-9 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                      />
                      <p className="text-[11px] text-[#6B7280] mt-1">
                        Belum ada daftar meja. Tambahkan di Pengaturan Nomor Meja.
                      </p>
                    </>
                  )}
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="pos-pickup"
                    className="block text-[12.5px] font-medium text-[#4B5563] mb-1"
                  >
                    Catatan Ambil
                  </label>
                  <input
                    id="pos-pickup"
                    type="text"
                    value={pickupNote}
                    onChange={(e) => setPickupNote(e.target.value)}
                    placeholder="Contoh: Jam 13:00"
                    className="w-full h-9 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {settings.enableEventLinking && (
              <div>
                <label
                  htmlFor="pos-event"
                  className="block text-[12.5px] font-medium text-[#4B5563] mb-1"
                >
                  Kaitkan ke Event (Opsional)
                </label>
                <select
                  id="pos-event"
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[13.5px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
                >
                  <option value="">Pesanan Reguler (Non-Event)</option>
                  {events
                    .filter((evt) => settings.showCompletedEventsInDropdown || evt.status !== 'Selesai')
                    .map((evt) => (
                      <option key={evt.id} value={evt.id}>
                        {evt.name}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {/* Cart Items List */}
            <div className="pt-3 border-t border-[#E4E7EC]">
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-[13px] font-semibold text-[#111827]">Daftar Item</h3>
                <span className="text-[12px] text-[#6B7280] tabular-nums">
                  {cart.reduce((s, c) => s + c.qty, 0)} porsi
                </span>
              </div>

              {cart.length === 0 ? (
                <div className="py-7 text-center border border-dashed border-[#D0D5DD] rounded-lg">
                  <p className="text-[13px] text-[#6B7280]">
                    Klik menu di samping untuk menambahkan pesanan.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#F2F4F7] max-h-60 overflow-y-auto pr-1">
                  {cart.map((entry) => (
                    <li key={entry.item.key} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-medium text-[#111827] truncate">
                          {entry.item.name}
                        </p>
                        <p className="text-[12px] font-mono tabular-nums text-[#6B7280]">
                          {entry.item.itemType === 'paket'
                            ? `Paket ${entry.item.pax || 1} orang · `
                            : ''}
                          {formatRupiah(entry.item.price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateQty(entry.item.key, -1)}
                          aria-label={`Kurangi ${entry.item.name}`}
                          className="w-7 h-7 rounded-md border border-[#E4E7EC] flex items-center justify-center text-[#4B5563] hover:bg-[#F2F4F7] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center text-[13px] font-semibold tabular-nums text-[#111827]">
                          {entry.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(entry.item.key, 1)}
                          aria-label={`Tambah ${entry.item.name}`}
                          className="w-7 h-7 rounded-md border border-[#E4E7EC] flex items-center justify-center text-[#4B5563] hover:bg-[#F2F4F7] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromCart(entry.item.key)}
                          aria-label={`Hapus ${entry.item.name}`}
                          className="w-7 h-7 rounded-md flex items-center justify-center text-[#9CA3AF] hover:text-[#BE123C] cursor-pointer ml-0.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Discount & Payment */}
            <div className="pt-3 border-t border-[#E4E7EC] space-y-3">
              <div className={`grid gap-3 ${settings.allowDiscountInPos ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {settings.allowDiscountInPos && (
                  <div>
                    <label
                      htmlFor="pos-discount"
                      className="block text-[12.5px] font-medium text-[#4B5563] mb-1"
                    >
                      Diskon (Rp)
                    </label>
                    <input
                      id="pos-discount"
                      type="number"
                      min={0}
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg bg-white border border-[#D0D5DD] font-mono tabular-nums text-[13px] text-[#111827] focus:border-[#0F5132] focus:outline-none"
                    />
                  </div>
                )}
                <div>
                  <label
                    htmlFor="pos-payment"
                    className="block text-[12.5px] font-medium text-[#4B5563] mb-1"
                  >
                    Pembayaran
                  </label>
                  <select
                    id="pos-payment"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#D0D5DD] text-[13px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
                  >
                    {availablePaymentMethods.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {paymentMethod === 'Tunai' && cart.length > 0 && (
                <div>
                  <label
                    htmlFor="pos-paid"
                    className="block text-[12.5px] font-medium text-[#4B5563] mb-1"
                  >
                    Nominal Diterima (Rp)
                  </label>
                  <input
                    id="pos-paid"
                    type="number"
                    min={0}
                    value={amountPaidInput}
                    onChange={(e) => setAmountPaidInput(e.target.value)}
                    placeholder={String(grandTotal)}
                    className="w-full h-9 px-3 rounded-lg bg-white border border-[#D0D5DD] font-mono tabular-nums text-[13px] text-[#111827] focus:border-[#0F5132] focus:outline-none"
                  />
                  {amountPaidInput && (
                    <p
                      className={`text-[12px] font-mono tabular-nums mt-1 ${
                        changeAmount >= 0 ? 'text-[#15803D]' : 'text-[#BE123C]'
                      }`}
                    >
                      {changeAmount >= 0
                        ? `Kembalian: ${formatRupiah(changeAmount)}`
                        : `Kurang bayar: ${formatRupiah(Math.abs(changeAmount))}`}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="pos-note"
                  className="block text-[12.5px] font-medium text-[#4B5563] mb-1"
                >
                  Catatan Pesanan (Opsional)
                </label>
                <input
                  id="pos-note"
                  type="text"
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="Contoh: Kurang pedas, pisah sambal"
                  className="w-full h-9 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
            </div>

            {/* Totals Breakdown */}
            <dl className="pt-3 border-t border-[#E4E7EC] space-y-1.5 text-[13px]">
              <div className="flex justify-between gap-2">
                <dt className="text-[#6B7280]">Subtotal</dt>
                <dd className="font-mono tabular-nums text-[#111827]">{formatRupiah(subtotal)}</dd>
              </div>
              {discount > 0 && (
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6B7280]">Diskon</dt>
                  <dd className="font-mono tabular-nums text-[#B45309]">-{formatRupiah(discount)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt className="text-[#6B7280]">Pajak ({settings.taxPercent}%)</dt>
                <dd className="font-mono tabular-nums text-[#111827]">{formatRupiah(taxAmount)}</dd>
              </div>
              {orderType === 'dine_in' && settings.serviceChargePercent > 0 && (
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6B7280]">
                    Service Charge ({settings.serviceChargePercent}%)
                  </dt>
                  <dd className="font-mono tabular-nums text-[#111827]">
                    {formatRupiah(serviceCharge)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-2 pt-2.5 border-t border-[#E4E7EC] text-[15px] font-semibold">
                <dt className="text-[#111827]">Total Tagihan</dt>
                <dd className="font-mono tabular-nums text-[#0F5132]">{formatRupiah(grandTotal)}</dd>
              </div>
            </dl>

            <button
              type="submit"
              disabled={cart.length === 0 || (paymentMethod === 'Tunai' && Boolean(amountPaidInput) && changeAmount < 0)}
              className="w-full h-11 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] disabled:bg-[#D0D5DD] disabled:text-[#6B7280] disabled:cursor-not-allowed text-white text-[14px] font-semibold transition-colors duration-150 cursor-pointer"
            >
              Simpan Pesanan · {formatRupiah(grandTotal)}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
