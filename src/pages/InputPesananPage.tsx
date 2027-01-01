import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type {
  Category,
  Customer,
  EventRecord,
  GlobalSettings,
  MenuItem,
  Order,
  OrderStatus,
  OrderType,
  PackageItem,
  PackageRecord,
  PaymentMethod,
  PaymentType,
  RouteKey,
  TableRecord,
} from '../types';
import { formatOrderType, formatRupiah, getCurrentTime, getTodayIso } from '../utils/format';
import { SYSTEM_CODE_PREFIXES, generateUniqueOrderCode } from '../utils/codeGenerator';
import {
  getTableOccupancy,
  normalizeTableNumber,
  sortTablesNaturally,
} from '../utils/tableStatus';
import { CustomerAutocomplete } from '../components/CustomerAutocomplete';

interface OrderRowDraft {
  rowId: string;
  selectionKey: string; // menu:<id> | paket:<id>
  qty: number;
  note: string;
}

interface SelectableOrderItem {
  selectionKey: string;
  id: string;
  itemType: 'menu' | 'paket';
  name: string;
  categoryName: string;
  price: number;
  pax?: number;
  packageItems?: PackageItem[];
}

interface InputPesananPageProps {
  menuItems: MenuItem[];
  packages: PackageRecord[];
  categories: Category[];
  events: EventRecord[];
  customers: Customer[];
  tables: TableRecord[];
  orders: Order[];
  lastOrderSeq?: number;
  settings: GlobalSettings;
  cashierName: string;
  onCreateOrder: (order: Order) => void;
  onNavigate: (route: RouteKey) => void;
}

const STATUS_OPTIONS: OrderStatus[] = ['Menunggu', 'Diproses', 'Selesai'];
const PAYMENT_METHODS: PaymentMethod[] = ['Tunai', 'QRIS', 'Transfer Bank', 'Kartu Debit'];
const getDefaultDateTimeLocal = () => `${getTodayIso()}T${getCurrentTime()}`;

export function InputPesananPage({
  menuItems,
  packages,
  categories,
  events,
  customers,
  tables,
  orders,
  lastOrderSeq = 0,
  settings,
  cashierName,
  onCreateOrder,
  onNavigate,
}: InputPesananPageProps) {
  const availableItems = useMemo(() => menuItems.filter((m) => m.available), [menuItems]);
  const availablePackages = useMemo(() => packages.filter((p) => p.available), [packages]);
  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const [orderDateTime, setOrderDateTime] = useState(() => getDefaultDateTimeLocal());
  const todayIso = getTodayIso();
  const [rawSelectedOrderDate] = orderDateTime.split('T');
  const isOrderToday =
    !rawSelectedOrderDate || !/^\d{4}-\d{2}-\d{2}$/.test(rawSelectedOrderDate)
      ? true
      : rawSelectedOrderDate === todayIso;

  const rawTableOptions = useMemo(
    () =>
      sortTablesNaturally(tables.filter((t) => t.active)).map((table) => ({
        table,
        occupancy: getTableOccupancy(table, orders),
      })),
    [tables, orders],
  );
  const activeTableOptions = useMemo(
    () =>
      isOrderToday
        ? rawTableOptions
        : rawTableOptions.map(({ table }) => ({
            table,
            occupancy: {
              status: 'tersedia' as const,
              unavailable: false,
              label: 'Tersedia',
            },
          })),
    [isOrderToday, rawTableOptions],
  );
  const availableTableCount = activeTableOptions.filter((x) => !x.occupancy.unavailable).length;
  const unavailableTableCount = activeTableOptions.length - availableTableCount;

  const selectableByKey = useMemo(() => {
    const map = new Map<string, SelectableOrderItem>();
    for (const item of menuItems) {
      map.set(`menu:${item.id}`, {
        selectionKey: `menu:${item.id}`,
        id: item.id,
        itemType: 'menu',
        name: item.name,
        categoryName: categoryMap[item.categoryId] || 'Umum',
        price: item.price,
      });
    }
    for (const pkg of packages) {
      map.set(`paket:${pkg.id}`, {
        selectionKey: `paket:${pkg.id}`,
        id: pkg.id,
        itemType: 'paket',
        name: pkg.name,
        categoryName: 'Paket',
        price: pkg.price,
        pax: Math.max(1, pkg.pax || 1),
        packageItems: pkg.items.map((it) => ({
          menuItemId: it.menuItemId,
          name: it.name,
          qty: Math.max(1, it.qty || 1),
        })),
      });
    }
    return map;
  }, [menuItems, packages, categoryMap]);

  const defaultSelectionKey = availableItems[0]
    ? `menu:${availableItems[0].id}`
    : availablePackages[0]
    ? `paket:${availablePackages[0].id}`
    : '';

  const availablePaymentMethods = useMemo(
    () =>
      settings.enabledPaymentMethods.length > 0
        ? settings.enabledPaymentMethods
        : PAYMENT_METHODS,
    [settings.enabledPaymentMethods],
  );

  const [inputDate, setInputDate] = useState(() => getTodayIso());
  const [orderType, setOrderType] = useState<OrderType | ''>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [pickupNote, setPickupNote] = useState('');
  const [shippingFeeInput, setShippingFeeInput] = useState('0');
  const [eventId, setEventId] = useState('');
  const [status, setStatus] = useState<OrderStatus>(settings.defaultOrderStatus);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    availablePaymentMethods.includes('Transfer Bank') ? 'Transfer Bank' : availablePaymentMethods[0],
  );
  const [paymentType, setPaymentType] = useState<PaymentType>('lunas');
  const [partialAmountInput, setPartialAmountInput] = useState('');
  const [discountInput, setDiscountInput] = useState('0');
  const [generalNote, setGeneralNote] = useState('');

  useEffect(() => {
    setStatus(settings.defaultOrderStatus);
  }, [settings.defaultOrderStatus]);

  useEffect(() => {
    if (!availablePaymentMethods.includes(paymentMethod)) {
      setPaymentMethod(availablePaymentMethods[0]);
    }
  }, [availablePaymentMethods, paymentMethod]);
  const [rows, setRows] = useState<OrderRowDraft[]>([
    {
      rowId: `row-1`,
      selectionKey: defaultSelectionKey,
      qty: 1,
      note: '',
    },
  ]);

  useEffect(() => {
    if (!defaultSelectionKey) return;
    setRows((prev) =>
      prev.map((row) => (row.selectionKey ? row : { ...row, selectionKey: defaultSelectionKey })),
    );
  }, [defaultSelectionKey]);

  useEffect(() => {
    if (!tableNumber || activeTableOptions.length === 0) return;
    const matched = activeTableOptions.find(
      (x) => normalizeTableNumber(x.table.number) === normalizeTableNumber(tableNumber),
    );
    if (matched && matched.occupancy.unavailable) {
      setTableNumber('');
    }
  }, [activeTableOptions, tableNumber]);

  const [formError, setFormError] = useState('');

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        rowId: `row-${Date.now()}`,
        selectionKey: defaultSelectionKey,
        qty: 1,
        note: '',
      },
    ]);
  };

  const updateRow = (rowId: string, patch: Partial<OrderRowDraft>) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.rowId !== rowId) : prev));
  };

  const resolvedRows = useMemo(
    () =>
      rows
        .map((row) => {
          const item = selectableByKey.get(row.selectionKey);
          return { row, item };
        })
        .filter((x): x is { row: OrderRowDraft; item: SelectableOrderItem } => Boolean(x.item)),
    [rows, selectableByKey],
  );

  const subtotal = resolvedRows.reduce((sum, { row, item }) => sum + item.price * Math.max(1, row.qty), 0);
  const discount = Math.min(Math.max(0, Number(discountInput) || 0), subtotal);
  const taxable = subtotal - discount;
  const taxAmount = Math.round((taxable * settings.taxPercent) / 100);
  const serviceCharge =
    orderType === 'dine_in' ? Math.round((taxable * settings.serviceChargePercent) / 100) : 0;
  const shippingFee = orderType === 'antar' ? Math.max(0, Number(shippingFeeInput) || 0) : 0;
  const total = taxable + taxAmount + serviceCharge + shippingFee;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(orderDateTime)) {
      setFormError('Mohon isi tanggal dan jam pesanan terlebih dahulu.');
      return;
    }
    if (!orderType) {
      setFormError('Mohon pilih jenis pesanan terlebih dahulu.');
      return;
    }
    if (!customerName.trim()) {
      setFormError('Mohon isi nama pelanggan terlebih dahulu.');
      return;
    }
    if (settings.requirePhoneInOrder && !customerPhone.trim()) {
      setFormError('Nomor telepon / WhatsApp wajib diisi sesuai pengaturan pesanan.');
      return;
    }
    if (orderType === 'dine_in' && settings.requireTableForDineIn && !tableNumber.trim()) {
      setFormError('Nomor meja wajib diisi untuk pesanan Dine In sesuai pengaturan pesanan.');
      return;
    }
    if (orderType === 'dine_in' && tableNumber.trim()) {
      const matched = activeTableOptions.find(
        (x) => normalizeTableNumber(x.table.number) === normalizeTableNumber(tableNumber),
      );
      if (matched && matched.occupancy.unavailable) {
        setFormError(
          `Meja "${matched.table.number}" sedang ${matched.occupancy.status} dan tidak dapat dipilih.`,
        );
        return;
      }
    }
    const partialAmount = Math.max(0, Number(partialAmountInput) || 0);
    if (paymentType === 'sebagian') {
      if (partialAmount <= 0) {
        setFormError('Mohon isi nominal bayar sebagian.');
        return;
      }
      if (partialAmount > total) {
        setFormError('Nominal bayar sebagian tidak boleh melebihi total pesanan.');
        return;
      }
    }
    if (resolvedRows.length === 0) {
      setFormError('Pilih minimal satu item menu makanan atau paket.');
      return;
    }
    setFormError('');

    const [rawOrderDate, rawOrderTime] = orderDateTime.split('T');
    const finalOrderDate =
      rawOrderDate && /^\d{4}-\d{2}-\d{2}$/.test(rawOrderDate) ? rawOrderDate : getTodayIso();
    const finalOrderTime =
      rawOrderTime && /^\d{2}:\d{2}/.test(rawOrderTime) ? rawOrderTime.slice(0, 5) : getCurrentTime();
    const todayIso = getTodayIso();

    const activePrefix =
      settings.enableEventLinking && eventId
        ? SYSTEM_CODE_PREFIXES.eventOrder
        : SYSTEM_CODE_PREFIXES.inputOrder;
    const code = generateUniqueOrderCode(activePrefix, orders, lastOrderSeq);
    const newOrder: Order = {
      id: `ord-${Date.now()}`,
      code,
      source: 'input_pesanan',
      inputDate: todayIso,
      date: finalOrderDate,
      time: finalOrderTime,
      orderType,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || undefined,
      tableNumber: orderType === 'dine_in' ? tableNumber.trim() || 'Belum ditentukan' : undefined,
      pickupNote: orderType === 'antar' ? pickupNote.trim() || undefined : undefined,
      eventId: settings.enableEventLinking ? eventId || undefined : undefined,
      items: resolvedRows.map(({ row, item }) => ({
        menuItemId: item.id,
        itemType: item.itemType,
        packageId: item.itemType === 'paket' ? item.id : undefined,
        packagePax: item.itemType === 'paket' ? item.pax : undefined,
        packageItems: item.itemType === 'paket' ? item.packageItems : undefined,
        name: item.name,
        categoryName: item.categoryName,
        price: item.price,
        qty: Math.max(1, row.qty),
        note: row.note.trim() || undefined,
      })),
      subtotal,
      discount,
      taxAmount,
      serviceCharge,
      shippingFee: orderType === 'antar' ? shippingFee : undefined,
      total,
      paymentMethod,
      paymentType,
      partialPaymentAmount: paymentType === 'sebagian' ? partialAmount : undefined,
      status,
      cashierName,
      note: generalNote.trim() || undefined,
    };

    onCreateOrder(newOrder);
    setInputDate(todayIso);
    setOrderDateTime(getDefaultDateTimeLocal());
    setOrderType('');
    setCustomerName('');
    setCustomerPhone('');
    setTableNumber('');
    setPickupNote('');
    setShippingFeeInput('0');
    setEventId('');
    setPaymentType('lunas');
    setPartialAmountInput('');
    setDiscountInput('0');
    setGeneralNote('');
    setRows([
      {
        rowId: `row-${Date.now()}`,
        selectionKey: defaultSelectionKey,
        qty: 1,
        note: '',
      },
    ]);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className="xl:col-span-8 space-y-6 min-w-0">
        {/* Section 1: Informasi Pesanan */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="border-b border-[#E4E7EC] pb-3.5">
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Informasi Pesanan
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-0.5">
              Catat pesanan manual dari meja, telepon, WhatsApp, atau kebutuhan event.
            </p>
          </div>

          {formError && (
            <div
              role="alert"
              className="px-4 py-3 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[13px] font-medium text-[#BE123C]"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ip-input-date" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Tanggal Input
              </label>
              <input
                id="ip-input-date"
                type="date"
                value={inputDate}
                readOnly
                disabled
                aria-readonly="true"
                className="w-full h-10 px-3 rounded-lg bg-[#F8F9FA] border border-[#E4E7EC] text-[14px] text-[#4B5563] tabular-nums cursor-not-allowed select-none opacity-100"
              />
              <p className="text-[11.5px] text-[#6B7280] mt-1">
                Otomatis sesuai tanggal penginputan data (tidak dapat diubah).
              </p>
            </div>

            <div>
              <label htmlFor="ip-datetime" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Tanggal &amp; Jam Pesanan <span className="text-[#BE123C]">*</span>
              </label>
              <input
                id="ip-datetime"
                type="datetime-local"
                required
                value={orderDateTime}
                onChange={(e) => {
                  setOrderDateTime(e.target.value);
                  if (formError) setFormError('');
                }}
                className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] tabular-nums focus:border-[#0F5132] focus:outline-none"
              />
              <p className="text-[11.5px] text-[#6B7280] mt-1">
                Dapat diubah sesuai tanggal dan jam pesanan pelanggan.
              </p>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="ip-type" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Jenis Pesanan
              </label>
              <select
                id="ip-type"
                required
                value={orderType}
                onChange={(e) => {
                  const next = e.target.value as OrderType | '';
                  setOrderType(next);
                  if (next !== 'dine_in') setTableNumber('');
                  if (formError) setFormError('');
                }}
                className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
              >
                <option value="">Pilih Jenis Pesanan</option>
                <option value="dine_in">Dine In (Makan di Tempat)</option>
                <option value="take_away">Take Away (Bawa Pulang)</option>
                <option value="antar">Antar</option>
              </select>
            </div>

            {orderType === 'dine_in' && (
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="ip-table" className="block text-[13px] font-medium text-[#374151]">
                    Nomor Meja{' '}
                    {settings.requireTableForDineIn && <span className="text-[#BE123C]">*</span>}
                  </label>
                  <button
                    type="button"
                    onClick={() => onNavigate('pengaturan-meja')}
                    className="text-[12px] font-medium text-[#0F5132] hover:underline cursor-pointer"
                  >
                    Atur Meja
                  </button>
                </div>
                {activeTableOptions.length > 0 ? (
                  <>
                    <select
                      id="ip-table"
                      required={settings.requireTableForDineIn}
                      value={tableNumber}
                      onChange={(e) => {
                        setTableNumber(e.target.value);
                        if (formError) setFormError('');
                      }}
                      className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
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
                            : `${table.number} (${table.capacity} kursi)`}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11.5px] text-[#6B7280] mt-1 tabular-nums">
                      {isOrderToday
                        ? `${availableTableCount} meja tersedia · ${unavailableTableCount} terpakai/reservasi`
                        : `Semua meja (${activeTableOptions.length}) tersedia karena tanggal pesanan bukan hari ini.`}
                    </p>
                  </>
                ) : (
                  <>
                    <input
                      id="ip-table"
                      type="text"
                      required={settings.requireTableForDineIn}
                      value={tableNumber}
                      onChange={(e) => {
                        setTableNumber(e.target.value);
                        if (formError) setFormError('');
                      }}
                      placeholder="Contoh: Meja 05"
                      className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                    />
                    <p className="text-[11.5px] text-[#6B7280] mt-1">
                      Belum ada daftar meja. Tambahkan di Pengaturan Nomor Meja agar meja yang dipesan terkunci otomatis.
                    </p>
                  </>
                )}
              </div>
            )}

            <div>
              <label htmlFor="ip-name" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Nama Pelanggan <span className="text-[#BE123C]">*</span>
              </label>
              <CustomerAutocomplete
                id="ip-name"
                required
                value={customerName}
                customers={customers}
                placeholder="Ketik nama pelanggan..."
                onChange={(val) => {
                  setCustomerName(val);
                  if (formError) setFormError('');
                }}
                onSelectCustomer={(customer) => {
                  setCustomerName(customer.name);
                  if (customer.phone) setCustomerPhone(customer.phone);
                  if (customer.address) setPickupNote(customer.address);
                  if (formError) setFormError('');
                }}
              />
            </div>

            <div>
              <label htmlFor="ip-phone" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Nomor Telepon / WhatsApp{' '}
                {settings.requirePhoneInOrder && <span className="text-[#BE123C]">*</span>}
              </label>
              <input
                id="ip-phone"
                type="tel"
                required={settings.requirePhoneInOrder}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="0812-xxxx-xxxx"
                className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] placeholder:text-[#9CA3AF] tabular-nums focus:border-[#0F5132] focus:outline-none"
              />
            </div>

            {orderType === 'antar' && (
              <>
                <div>
                  <label htmlFor="ip-pickup" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Alamat
                  </label>
                  <input
                    id="ip-pickup"
                    type="text"
                    value={pickupNote}
                    onChange={(e) => setPickupNote(e.target.value)}
                    placeholder="Contoh: Jl. Melati No. 12, Jakarta"
                    className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ip-shipping" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Ongkos Kirim (Rp)
                  </label>
                  <input
                    id="ip-shipping"
                    type="number"
                    min={0}
                    value={shippingFeeInput}
                    onChange={(e) => setShippingFeeInput(e.target.value)}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] font-mono tabular-nums text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </>
            )}

            {settings.enableEventLinking && (
              <div>
                <label htmlFor="ip-event" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                  Event Terkait (Opsional)
                </label>
                <select
                  id="ip-event"
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
                >
                  <option value="">Pesanan Reguler</option>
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
          </div>
        </section>

        {/* Section 2: Rincian Menu */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E4E7EC] pb-3.5">
            <div>
              <h2 className="font-display text-[16px] font-semibold text-[#111827]">
                Rincian Item Menu &amp; Paket
              </h2>
              <p className="text-[13px] text-[#6B7280] mt-0.5">
                Tambahkan satu atau beberapa menu makanan, minuman, maupun paket.
              </p>
            </div>
            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#111827] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Baris</span>
            </button>
          </div>

          <div className="space-y-3">
            {rows.map((row, idx) => {
              const selected = selectableByKey.get(row.selectionKey);
              const lineTotal = selected ? selected.price * Math.max(1, row.qty) : 0;
              return (
                <div
                  key={row.rowId}
                  className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pb-3 border-b border-[#F2F4F7] last:border-b-0 last:pb-0"
                >
                  <div className="md:col-span-5">
                    <label
                      htmlFor={`row-menu-${row.rowId}`}
                      className="block text-[12px] font-medium text-[#4B5563] mb-1"
                    >
                      Item #{idx + 1}
                    </label>
                    <select
                      id={`row-menu-${row.rowId}`}
                      value={row.selectionKey}
                      onChange={(e) => updateRow(row.rowId, { selectionKey: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[13.5px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
                    >
                      {availableItems.length === 0 && availablePackages.length === 0 && (
                        <option value="">Belum ada menu atau paket tersedia</option>
                      )}
                      {availableItems.length > 0 && (
                        <optgroup label="Menu Makanan">
                          {availableItems.map((item) => (
                            <option key={`menu:${item.id}`} value={`menu:${item.id}`}>
                              {item.name} — {formatRupiah(item.price)}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {availablePackages.length > 0 && (
                        <optgroup label="Paket Makanan">
                          {availablePackages.map((pkg) => (
                            <option key={`paket:${pkg.id}`} value={`paket:${pkg.id}`}>
                              {pkg.name} ({Math.max(1, pkg.pax || 1)} orang) — {formatRupiah(pkg.price)}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label
                      htmlFor={`row-qty-${row.rowId}`}
                      className="block text-[12px] font-medium text-[#4B5563] mb-1"
                    >
                      Jumlah
                    </label>
                    <input
                      id={`row-qty-${row.rowId}`}
                      type="number"
                      min={1}
                      value={row.qty}
                      onChange={(e) => updateRow(row.rowId, { qty: Math.max(1, Number(e.target.value) || 1) })}
                      className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[13.5px] font-mono tabular-nums text-[#111827] focus:border-[#0F5132] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label
                      htmlFor={`row-note-${row.rowId}`}
                      className="block text-[12px] font-medium text-[#4B5563] mb-1"
                    >
                      Catatan Item
                    </label>
                    <input
                      id={`row-note-${row.rowId}`}
                      type="text"
                      value={row.note}
                      onChange={(e) => updateRow(row.rowId, { note: e.target.value })}
                      placeholder="Opsional"
                      className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-2 h-10">
                    <span className="font-mono text-[13px] font-semibold tabular-nums text-[#111827]">
                      {formatRupiah(lineTotal)}
                    </span>
                    <button
                      type="button"
                      disabled={rows.length === 1}
                      onClick={() => removeRow(row.rowId)}
                      aria-label={`Hapus baris ${idx + 1}`}
                      className="p-2 rounded-md text-[#6B7280] hover:text-[#BE123C] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 3: Pembayaran & Catatan */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E4E7EC] pb-3.5">
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Status &amp; Pembayaran
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="ip-status" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Status Awal
              </label>
              <select
                id="ip-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as OrderStatus)}
                className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ip-payment" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Metode Pembayaran
              </label>
              <select
                id="ip-payment"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
              >
                {availablePaymentMethods.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ip-payment-type" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Jenis Pembayaran
              </label>
              <select
                id="ip-payment-type"
                value={paymentType}
                onChange={(e) => {
                  const next = e.target.value as PaymentType;
                  setPaymentType(next);
                  if (next === 'lunas') setPartialAmountInput('');
                  if (formError) setFormError('');
                }}
                className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
              >
                <option value="lunas">Lunas</option>
                <option value="sebagian">Sebagian</option>
              </select>
            </div>
            <div>
              <label htmlFor="ip-discount" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Diskon (Rp)
              </label>
              <input
                id="ip-discount"
                type="number"
                min={0}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] font-mono tabular-nums text-[14px] text-[#111827] focus:border-[#0F5132] focus:outline-none"
              />
            </div>
          </div>

          {paymentType === 'sebagian' && (
            <div className="max-w-xs">
              <label
                htmlFor="ip-partial-amount"
                className="block text-[13px] font-medium text-[#374151] mb-1.5"
              >
                Bayar Sebagian (Rp) <span className="text-[#BE123C]">*</span>
              </label>
              <input
                id="ip-partial-amount"
                type="number"
                required
                min={1}
                max={total > 0 ? total : undefined}
                value={partialAmountInput}
                onChange={(e) => {
                  setPartialAmountInput(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="Masukkan nominal yang dibayar"
                className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] font-mono tabular-nums text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="ip-note" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Catatan Tambahan
            </label>
            <textarea
              id="ip-note"
              rows={2}
              value={generalNote}
              onChange={(e) => setGeneralNote(e.target.value)}
              placeholder="Instruksi khusus untuk dapur atau pengantaran..."
              className="w-full p-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
        </section>
      </div>

      {/* Right Summary Panel */}
      <aside className="xl:col-span-4 xl:sticky xl:top-22 min-w-0">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E4E7EC] pb-3.5">
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Ringkasan Pesanan
            </h2>
            <p className="text-[12.5px] font-mono tabular-nums text-[#6B7280] mt-0.5">
              {generateUniqueOrderCode(
                settings.enableEventLinking && eventId
                  ? SYSTEM_CODE_PREFIXES.eventOrder
                  : SYSTEM_CODE_PREFIXES.inputOrder,
                orders,
                lastOrderSeq,
              )}{' '}
              · {orderType ? formatOrderType(orderType) : 'Belum dipilih'}
            </p>
          </div>

          <dl className="space-y-2 text-[13.5px]">
            {orderType === 'dine_in' && (
              <div className="flex justify-between gap-2">
                <dt className="text-[#6B7280]">Nomor Meja</dt>
                <dd className="font-medium text-[#111827]">
                  {tableNumber.trim() || 'Belum dipilih'}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <dt className="text-[#6B7280]">Jumlah Porsi</dt>
              <dd className="tabular-nums font-medium text-[#111827]">
                {resolvedRows.reduce((s, r) => s + Math.max(1, r.row.qty), 0)} porsi
              </dd>
            </div>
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
                <dd className="font-mono tabular-nums text-[#111827]">{formatRupiah(serviceCharge)}</dd>
              </div>
            )}
            {orderType === 'antar' && (
              <div className="flex justify-between gap-2">
                <dt className="text-[#6B7280]">Ongkos Kirim</dt>
                <dd className="font-mono tabular-nums text-[#111827]">{formatRupiah(shippingFee)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-2 pt-3 border-t border-[#E4E7EC] text-[15.5px] font-semibold">
              <dt className="text-[#111827]">Total Estimasi</dt>
              <dd className="font-mono tabular-nums text-[#0F5132]">{formatRupiah(total)}</dd>
            </div>
            {paymentType === 'sebagian' && (
              <>
                <div className="flex justify-between gap-2 text-[13px]">
                  <dt className="text-[#6B7280]">Bayar Sebagian</dt>
                  <dd className="font-mono tabular-nums font-medium text-[#111827]">
                    {formatRupiah(Math.max(0, Number(partialAmountInput) || 0))}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 text-[13px]">
                  <dt className="text-[#6B7280]">Sisa Pembayaran</dt>
                  <dd className="font-mono tabular-nums font-medium text-[#B45309]">
                    {formatRupiah(Math.max(0, total - (Number(partialAmountInput) || 0)))}
                  </dd>
                </div>
              </>
            )}
          </dl>

          <div className="pt-2 space-y-2.5">
            <button
              type="submit"
              className="w-full h-11 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[14px] font-semibold transition-colors cursor-pointer"
            >
              Simpan Pesanan
            </button>
            <button
              type="button"
              onClick={() => onNavigate('rekap-pesanan')}
              className="w-full h-10 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[#374151] text-[13.5px] font-medium transition-colors cursor-pointer"
            >
              Lihat Rekap Pesanan
            </button>
          </div>
        </div>
      </aside>
    </form>
  );
}
