import { FileText, Printer, X } from 'lucide-react';
import type { EventRecord, GlobalSettings, Order } from '../types';
import { formatOrderType, formatRupiah, formatShortDate } from '../utils/format';

interface InvoiceModalProps {
  order: Order | null;
  settings: GlobalSettings;
  events: EventRecord[];
  onClose: () => void;
  onSwitchToReceipt: (order: Order) => void;
}

export function formatInvoiceNumber(orderCode: string, prefix: string): string {
  const cleanPrefix = (prefix || 'INV').trim().toUpperCase();
  const suffix = orderCode.includes('-') ? orderCode.split('-').slice(1).join('-') : orderCode;
  return `${cleanPrefix}-${suffix}`;
}

export function InvoiceModal({
  order,
  settings,
  events,
  onClose,
  onSwitchToReceipt,
}: InvoiceModalProps) {
  if (!order) return null;

  const linkedEvent = order.eventId ? events.find((e) => e.id === order.eventId) : undefined;
  const eventName = linkedEvent?.name;
  const invoiceNo = formatInvoiceNumber(order.code, settings.invoicePrefix);
  const lokasiLabel =
    linkedEvent?.location ||
    (order.orderType === 'dine_in' ? order.tableNumber : order.pickupNote) ||
    settings.address ||
    '-';
  const totalItemCount = order.items.reduce((sum, item) => sum + item.qty, 0);
  const isPaid = order.status === 'Selesai';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Invoice ${invoiceNo}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Chrome */}
        <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-3 bg-[#F8F9FA]">
          <div>
            <h2 className="font-display text-[15.5px] font-semibold text-[#111827]">
              Pratinjau Invoice
            </h2>
            <p className="text-[12px] font-mono tabular-nums text-[#6B7280]">{invoiceNo}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup invoice"
            className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#E4E7EC] hover:text-[#111827] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Invoice Document Body */}
        <div className="p-6 sm:p-8 max-h-[72vh] overflow-y-auto bg-white space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#E4E7EC]">
            <div className="flex items-start gap-3.5">
              {settings.invoiceShowLogo && settings.logoUrl && (
                <img
                  src={settings.logoUrl}
                  alt={`Logo ${settings.businessName}`}
                  className="w-12 h-12 rounded-lg object-contain shrink-0 border border-[#F2F4F7] p-0.5"
                />
              )}
              <div>
                <p className="font-display text-[19px] font-bold text-[#111827] leading-tight">
                  {settings.businessName}
                </p>
                <p className="text-[12.5px] text-[#6B7280] mt-1 max-w-xs leading-relaxed">
                  {settings.address}
                </p>
                <p className="text-[12px] text-[#6B7280] mt-0.5 tabular-nums">
                  {settings.phone} · {settings.email}
                </p>
              </div>
            </div>

            <div className="sm:text-right shrink-0">
              <p className="font-display text-[22px] font-bold tracking-tight text-[#0F5132]">
                INVOICE
              </p>
              <p className="font-mono text-[13px] tabular-nums font-semibold text-[#111827] mt-0.5">
                {invoiceNo}
              </p>
              <p
                className={`text-[12px] font-medium mt-1 ${
                  isPaid ? 'text-[#15803D]' : 'text-[#B45309]'
                }`}
              >
                {isPaid ? 'Lunas' : `Status: ${order.status}`}
              </p>
            </div>
          </div>

          {/* Bill To & Order Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
            <div className="space-y-1">
              <p className="text-[11.5px] font-semibold text-[#6B7280] mb-1">Nama Pemesan</p>
              <p className="font-semibold text-[#111827]">
                {order.customerName || 'Pelanggan Umum'}
              </p>
              <dl className="space-y-1 pt-0.5">
                <div className="flex gap-2">
                  <dt className="text-[#6B7280] shrink-0">No. WhatsApp</dt>
                  <dd className="text-[#111827] tabular-nums">{order.customerPhone || '-'}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="text-[#6B7280] shrink-0">Lokasi</dt>
                  <dd className="text-[#111827]">{lokasiLabel}</dd>
                </div>
                {eventName && (
                  <div className="flex gap-2">
                    <dt className="text-[#6B7280] shrink-0">Event</dt>
                    <dd className="text-[#4B5563]">{eventName}</dd>
                  </div>
                )}
              </dl>
            </div>

            <dl className="space-y-1 sm:text-right">
              <div className="flex sm:justify-end justify-between gap-4">
                <dt className="text-[#6B7280]">Ref. Pesanan</dt>
                <dd className="font-mono tabular-nums text-[#111827]">{order.code}</dd>
              </div>
              <div className="flex sm:justify-end justify-between gap-4">
                <dt className="text-[#6B7280]">Tanggal Pesanan</dt>
                <dd className="tabular-nums text-[#111827]">{formatShortDate(order.date)}</dd>
              </div>
              <div className="flex sm:justify-end justify-between gap-4">
                <dt className="text-[#6B7280]">Jam Pesanan</dt>
                <dd className="tabular-nums text-[#111827]">{order.time}</dd>
              </div>
              <div className="flex sm:justify-end justify-between gap-4">
                <dt className="text-[#6B7280]">Jenis Pesanan</dt>
                <dd className="text-[#111827]">{formatOrderType(order.orderType)}</dd>
              </div>
              <div className="flex sm:justify-end justify-between gap-4">
                <dt className="text-[#6B7280]">Jumlah Item</dt>
                <dd className="font-mono tabular-nums text-[#111827]">{totalItemCount} item</dd>
              </div>
              <div className="flex sm:justify-end justify-between gap-4">
                <dt className="text-[#6B7280]">Metode Bayar</dt>
                <dd className="text-[#111827]">
                  {order.paymentMethod}
                  {order.paymentType === 'sebagian' ? ' · Sebagian' : ''}
                </dd>
              </div>
            </dl>
          </div>

          {/* Items Table */}
          <div className="border border-[#E4E7EC] rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-[#E4E7EC] text-[12px] font-semibold text-[#4B5563]">
                  <th className="py-2.5 px-4">Deskripsi Menu</th>
                  <th className="py-2.5 px-3 text-center w-16">Qty</th>
                  <th className="py-2.5 px-3 text-right w-28">Harga</th>
                  <th className="py-2.5 px-4 text-right w-32">Jumlah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F4F7]">
                {order.items.map((item, idx) => (
                  <tr key={`${item.menuItemId}-${idx}`}>
                    <td className="py-2.5 px-4">
                      <p className="font-medium text-[#111827]">{item.name}</p>
                      {item.note && <p className="text-[11.5px] text-[#6B7280]">{item.note}</p>}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono tabular-nums text-[#4B5563]">
                      {item.qty}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#4B5563]">
                      {formatRupiah(item.price)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#111827]">
                      {formatRupiah(item.price * item.qty)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="flex flex-col sm:flex-row justify-between gap-6 items-start">
            {/* Bank Info */}
            <div className="text-[12.5px] space-y-1 flex-1 min-w-0">
              {settings.invoiceShowBankInfo && settings.invoiceBankAccount && (
                <div className="p-3.5 rounded-lg bg-[#F8F9FA] border border-[#E4E7EC]">
                  <p className="font-semibold text-[#111827] mb-1">Informasi Transfer</p>
                  <p className="text-[#4B5563]">
                    {settings.invoiceBankName} ·{' '}
                    <span className="font-mono tabular-nums font-semibold text-[#111827]">
                      {settings.invoiceBankAccount}
                    </span>
                  </p>
                  <p className="text-[#6B7280]">a.n. {settings.invoiceBankHolder}</p>
                </div>
              )}
              {settings.invoiceTerms && (
                <p className="text-[12px] text-[#6B7280] leading-relaxed pt-1">
                  {settings.invoiceTerms}
                </p>
              )}
            </div>

            {/* Summary Numbers */}
            <dl className="w-full sm:w-64 space-y-1.5 text-[13px] shrink-0">
              <div className="flex justify-between gap-4">
                <dt className="text-[#6B7280]">Subtotal</dt>
                <dd className="font-mono tabular-nums text-[#111827]">
                  {formatRupiah(order.subtotal)}
                </dd>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="text-[#6B7280]">Diskon</dt>
                  <dd className="font-mono tabular-nums text-[#B45309]">
                    -{formatRupiah(order.discount)}
                  </dd>
                </div>
              )}
              {settings.invoiceShowTax && (
                <>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6B7280]">Pajak</dt>
                    <dd className="font-mono tabular-nums text-[#111827]">
                      {formatRupiah(order.taxAmount)}
                    </dd>
                  </div>
                  {order.serviceCharge > 0 && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#6B7280]">Service Charge</dt>
                      <dd className="font-mono tabular-nums text-[#111827]">
                        {formatRupiah(order.serviceCharge)}
                      </dd>
                    </div>
                  )}
                </>
              )}
              {order.shippingFee !== undefined && order.shippingFee > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="text-[#6B7280]">Ongkos Kirim</dt>
                  <dd className="font-mono tabular-nums text-[#111827]">
                    {formatRupiah(order.shippingFee)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4 pt-2 border-t border-[#E4E7EC] text-[15px] font-semibold">
                <dt className="text-[#111827]">Total Tagihan</dt>
                <dd className="font-mono tabular-nums text-[#0F5132]">{formatRupiah(order.total)}</dd>
              </div>
              {order.paymentType === 'sebagian' && order.partialPaymentAmount !== undefined && (
                <>
                  <div className="flex justify-between gap-4 text-[12.5px]">
                    <dt className="text-[#6B7280]">Bayar Sebagian</dt>
                    <dd className="font-mono tabular-nums text-[#111827]">
                      {formatRupiah(order.partialPaymentAmount)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 text-[12.5px] font-medium">
                    <dt className="text-[#6B7280]">Sisa Pembayaran</dt>
                    <dd className="font-mono tabular-nums text-[#B45309]">
                      {formatRupiah(Math.max(0, order.total - order.partialPaymentAmount))}
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </div>

          {/* Signature */}
          {settings.invoiceShowSignature && (
            <div className="pt-4 flex justify-end">
              <div className="text-center w-48">
                <p className="text-[12px] text-[#6B7280]">Hormat kami,</p>
                <div className="h-12 border-b border-[#D0D5DD] my-1" />
                <p className="text-[13px] font-semibold text-[#111827]">
                  {order.cashierName || settings.businessName}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => onSwitchToReceipt(order)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] transition-colors cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Lihat Struk</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] transition-colors cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Invoice</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
