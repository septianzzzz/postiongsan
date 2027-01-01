import { FileSpreadsheet, MessageCircle, Printer, X } from 'lucide-react';
import type { EventRecord, GlobalSettings, Order } from '../types';
import { formatOrderType, formatRupiah, formatShortDate } from '../utils/format';
import { openWhatsAppShare } from '../utils/whatsappMessage';

interface ReceiptModalProps {
  order: Order | null;
  settings: GlobalSettings;
  events: EventRecord[];
  onClose: () => void;
  onSwitchToInvoice?: (order: Order) => void;
}

export function ReceiptModal({
  order,
  settings,
  events,
  onClose,
  onSwitchToInvoice,
}: ReceiptModalProps) {
  if (!order) return null;

  const eventName = order.eventId ? events.find((e) => e.id === order.eventId)?.name : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Struk pesanan ${order.code}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">Detail &amp; Struk Pesanan</h2>
            <p className="text-[12.5px] font-mono tabular-nums text-[#6B7280] mt-0.5">{order.code}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup struk"
            className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F2F4F7] hover:text-[#111827] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-[70vh] overflow-y-auto">
          <div className="text-center pb-4 border-b border-dashed border-[#D0D5DD]">
            {settings.logoUrl && (
              <img
                src={settings.logoUrl}
                alt={`Logo ${settings.businessName}`}
                className="w-14 h-14 mx-auto mb-2 object-contain"
              />
            )}
            <p className="font-display text-[17px] font-bold text-[#111827]">{settings.businessName}</p>
            <p className="text-[12.5px] text-[#6B7280] mt-0.5">{settings.address}</p>
            <p className="text-[12px] text-[#6B7280] tabular-nums">{settings.phone}</p>
          </div>

          <dl className="py-4 space-y-1.5 text-[13px] border-b border-dashed border-[#D0D5DD]">
            <div className="flex justify-between gap-4">
              <dt className="text-[#6B7280]">Tanggal</dt>
              <dd className="text-[#111827] tabular-nums">
                {formatShortDate(order.date)} · {order.time}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#6B7280]">Jenis Pesanan</dt>
              <dd className="font-medium text-[#111827]">{formatOrderType(order.orderType)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#6B7280]">Pelanggan</dt>
              <dd className="text-[#111827]">{order.customerName || 'Pelanggan Umum'}</dd>
            </div>
            {order.orderType === 'dine_in' && order.tableNumber && (
              <div className="flex justify-between gap-4">
                <dt className="text-[#6B7280]">Nomor Meja</dt>
                <dd className="text-[#111827]">{order.tableNumber}</dd>
              </div>
            )}
            {order.orderType !== 'dine_in' && order.pickupNote && (
              <div className="flex justify-between gap-4">
                <dt className="text-[#6B7280]">
                  {order.orderType === 'antar' ? 'Alamat Antar' : 'Catatan Ambil'}
                </dt>
                <dd className="text-[#111827] text-right">{order.pickupNote}</dd>
              </div>
            )}
            {eventName && (
              <div className="flex justify-between gap-4">
                <dt className="text-[#6B7280]">Event</dt>
                <dd className="text-[#111827] text-right">{eventName}</dd>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <dt className="text-[#6B7280]">Kasir</dt>
              <dd className="text-[#111827]">{order.cashierName}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#6B7280]">Status</dt>
              <dd className="font-medium text-[#111827]">{order.status}</dd>
            </div>
          </dl>

          <div className="py-4 space-y-2.5 border-b border-dashed border-[#D0D5DD]">
            {order.items.map((item, idx) => (
              <div key={`${item.menuItemId}-${idx}`} className="flex items-start justify-between gap-4 text-[13px]">
                <div className="min-w-0">
                  <p className="text-[#111827] font-medium">{item.name}</p>
                  <p className="text-[12px] text-[#6B7280] tabular-nums">
                    {item.qty} × {formatRupiah(item.price)}
                    {item.note ? ` · ${item.note}` : ''}
                  </p>
                </div>
                <span className="font-mono tabular-nums text-[#111827] shrink-0">
                  {formatRupiah(item.price * item.qty)}
                </span>
              </div>
            ))}
          </div>

          <dl className="py-4 space-y-1.5 text-[13px]">
            <div className="flex justify-between gap-4">
              <dt className="text-[#6B7280]">Subtotal</dt>
              <dd className="font-mono tabular-nums text-[#111827]">{formatRupiah(order.subtotal)}</dd>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between gap-4">
                <dt className="text-[#6B7280]">Diskon</dt>
                <dd className="font-mono tabular-nums text-[#B45309]">-{formatRupiah(order.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <dt className="text-[#6B7280]">Pajak</dt>
              <dd className="font-mono tabular-nums text-[#111827]">{formatRupiah(order.taxAmount)}</dd>
            </div>
            {order.serviceCharge > 0 && (
              <div className="flex justify-between gap-4">
                <dt className="text-[#6B7280]">Service Charge</dt>
                <dd className="font-mono tabular-nums text-[#111827]">{formatRupiah(order.serviceCharge)}</dd>
              </div>
            )}
            {order.shippingFee !== undefined && order.shippingFee > 0 && (
              <div className="flex justify-between gap-4">
                <dt className="text-[#6B7280]">Ongkos Kirim</dt>
                <dd className="font-mono tabular-nums text-[#111827]">
                  {formatRupiah(order.shippingFee)}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-4 pt-2 border-t border-[#E4E7EC] text-[14.5px] font-semibold">
              <dt className="text-[#111827]">Total</dt>
              <dd className="font-mono tabular-nums text-[#0F5132]">{formatRupiah(order.total)}</dd>
            </div>
            <div className="flex justify-between gap-4 pt-1 text-[12.5px]">
              <dt className="text-[#6B7280]">Pembayaran</dt>
              <dd className="text-[#111827]">
                {order.paymentMethod}
                {order.paymentType === 'sebagian' ? ' · Sebagian' : ''}
              </dd>
            </div>
            {order.paymentType === 'sebagian' && order.partialPaymentAmount !== undefined && (
              <>
                <div className="flex justify-between gap-4 text-[12.5px]">
                  <dt className="text-[#6B7280]">Bayar Sebagian</dt>
                  <dd className="font-mono tabular-nums text-[#111827]">
                    {formatRupiah(order.partialPaymentAmount)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 text-[12.5px]">
                  <dt className="text-[#6B7280]">Sisa Pembayaran</dt>
                  <dd className="font-mono tabular-nums text-[#B45309]">
                    {formatRupiah(Math.max(0, order.total - order.partialPaymentAmount))}
                  </dd>
                </div>
              </>
            )}
            {order.paymentMethod === 'Tunai' && order.amountPaid !== undefined && (
              <>
                <div className="flex justify-between gap-4 text-[12.5px]">
                  <dt className="text-[#6B7280]">Nominal Bayar</dt>
                  <dd className="font-mono tabular-nums text-[#111827]">{formatRupiah(order.amountPaid)}</dd>
                </div>
                <div className="flex justify-between gap-4 text-[12.5px]">
                  <dt className="text-[#6B7280]">Kembalian</dt>
                  <dd className="font-mono tabular-nums text-[#111827]">{formatRupiah(order.change ?? 0)}</dd>
                </div>
              </>
            )}
          </dl>

          <p className="pt-3 border-t border-dashed border-[#D0D5DD] text-center text-[12px] text-[#6B7280]">
            {settings.receiptFooter}
          </p>
        </div>

        <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2.5">
          {onSwitchToInvoice ? (
            <button
              type="button"
              onClick={() => onSwitchToInvoice(order)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Lihat Invoice</span>
            </button>
          ) : (
            <div />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openWhatsAppShare(order, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#15803D] transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 text-[#16A34A]" />
              <span>Kirim WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Struk</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] transition-colors cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
