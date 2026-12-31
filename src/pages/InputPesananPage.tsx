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
  PaymentMethod,
  PaymentType,
  RouteKey,
} from '../types';
import { formatOrderType, formatRupiah, generateOrderCode, getCurrentTime, getTodayIso } from '../utils/format';
import { CustomerAutocomplete } from '../components/CustomerAutocomplete';

interface OrderRowDraft {
  rowId: string;
  menuItemId: string;
  qty: number;
  note: string;
}

interface InputPesananPageProps {
  menuItems: MenuItem[];
  categories: Category[];
  events: EventRecord[];
  customers: Customer[];
  ordersCount: number;
  settings: GlobalSettings;
  cashierName: string;
  onCreateOrder: (order: Order) => void;
  onNavigate: (route: RouteKey) => void;
}

const STATUS_OPTIONS: OrderStatus[] = ['Menunggu', 'Diproses', 'Selesai'];
const PAYMENT_METHODS: PaymentMethod[] = ['Tunai', 'QRIS', 'Transfer Bank', 'Kartu Debit'];

export function InputPesananPage({
  menuItems,
  categories,
  events,
  customers,
  ordersCount,
  settings,
  cashierName,
  onCreateOrder,
  onNavigate,
}: InputPesananPageProps) {
  const availableItems = useMemo(() => menuItems.filter((m) => m.available), [menuItems]);
  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const availablePaymentMethods = useMemo(
    () =>
      settings.enabledPaymentMethods.length > 0
        ? settings.enabledPaymentMethods
        : PAYMENT_METHODS,
    [settings.enabledPaymentMethods],
  );

  const [orderDate, setOrderDate] = useState(getTodayIso());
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
      menuItemId: availableItems[0]?.id || '',
      qty: 1,
      note: '',
    },
  ]);

  const [formError, setFormError] = useState('');

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        rowId: `row-${Date.now()}`,
        menuItemId: availableItems[0]?.id || '',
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
          const item = menuItems.find((m) => m.id === row.menuItemId);
          return { row, item };
        })
        .filter((x): x is { row: OrderRowDraft; item: MenuItem } => Boolean(x.item)),
    [rows, menuItems],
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
      setFormError('Pilih minimal satu item menu makanan.');
      return;
    }
    setFormError('');

    const activePrefix =
      settings.enableEventLinking && eventId
        ? settings.eventOrderCodePrefix
        : settings.orderInputCodePrefix;
    const code = generateOrderCode(activePrefix, ordersCount);
    const newOrder: Order = {
      id: `ord-${Date.now()}`,
      code,
      date: orderDate || getTodayIso(),
      time: getCurrentTime(),
      orderType,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || undefined,
      tableNumber: orderType === 'dine_in' ? tableNumber.trim() || 'Belum ditentukan' : undefined,
      pickupNote: orderType === 'antar' ? pickupNote.trim() || undefined : undefined,
      eventId: settings.enableEventLinking ? eventId || undefined : undefined,
      items: resolvedRows.map(({ row, item }) => ({
        menuItemId: item.id,
        name: item.name,
        categoryName: categoryMap[item.categoryId] || 'Umum',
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
        menuItemId: availableItems[0]?.id || '',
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
              <label htmlFor="ip-date" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Tanggal Pesanan
              </label>
              <input
                id="ip-date"
                type="date"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] tabular-nums focus:border-[#0F5132] focus:outline-none"
              />
            </div>

            <div>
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

            {orderType === 'dine_in' && (
              <div>
                <label htmlFor="ip-table" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                  Nomor Meja{' '}
                  {settings.requireTableForDineIn && <span className="text-[#BE123C]">*</span>}
                </label>
                <input
                  id="ip-table"
                  type="text"
                  required={settings.requireTableForDineIn}
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  placeholder="Contoh: Meja 05"
                  className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
            )}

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
                Rincian Item Menu
              </h2>
              <p className="text-[13px] text-[#6B7280] mt-0.5">
                Tambahkan satu atau beberapa menu makanan dan minuman.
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
              const selected = menuItems.find((m) => m.id === row.menuItemId);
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
                      Menu #{idx + 1}
                    </label>
                    <select
                      id={`row-menu-${row.rowId}`}
                      value={row.menuItemId}
                      onChange={(e) => updateRow(row.rowId, { menuItemId: e.target.value })}
                      className="w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[13.5px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
                    >
                      {availableItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} — {formatRupiah(item.price)}
                        </option>
                      ))}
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
              {generateOrderCode(
                settings.enableEventLinking && eventId
                  ? settings.eventOrderCodePrefix
                  : settings.orderInputCodePrefix,
                ordersCount,
              )}{' '}
              · {orderType ? formatOrderType(orderType) : 'Belum dipilih'}
            </p>
          </div>

          <dl className="space-y-2 text-[13.5px]">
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
