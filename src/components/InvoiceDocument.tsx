import type { EventRecord, GlobalSettings, Order, PackageRecord } from '../types';
import { formatOrderType, formatRupiah, formatShortDate } from '../utils/format';
import { resolveOrderItemPackageContents } from '../utils/packageDisplay';

export function formatInvoiceNumber(orderCode: string, prefix: string): string {
  const cleanPrefix = (prefix || 'INV').trim().toUpperCase();
  const suffix = orderCode.includes('-') ? orderCode.split('-').slice(1).join('-') : orderCode;
  return `${cleanPrefix}-${suffix}`;
}

interface InvoiceDocumentProps {
  order: Order;
  settings: GlobalSettings;
  events: EventRecord[];
  packages?: PackageRecord[];
  variant?: 'modal' | 'a4';
}

export function InvoiceDocument({
  order,
  settings,
  events,
  packages,
  variant = 'modal',
}: InvoiceDocumentProps) {
  const linkedEvent = order.eventId ? events.find((e) => e.id === order.eventId) : undefined;
  const eventName = linkedEvent?.name;
  const invoiceNo = formatInvoiceNumber(order.code, settings.invoicePrefix);
  const lokasiLabel =
    linkedEvent?.location ||
    (order.orderType === 'dine_in' ? order.tableNumber : order.pickupNote) ||
    settings.address ||
    '-';
  const totalItemCount = order.items.reduce((sum, item) => sum + item.qty, 0);
  const isPaid = order.paymentType !== 'sebagian' && order.status === 'Selesai';
  const hasSettlementInfo =
    order.settlementAmount !== undefined ||
    Boolean(order.settlementDate) ||
    Boolean(order.settlementNote?.trim());
  const isA4 = variant === 'a4';

  return (
    <div
      className={
        isA4
          ? 'p-8 sm:p-12 md:p-14 print:p-6 bg-white flex-1 flex flex-col justify-between gap-8'
          : 'p-6 sm:p-8 bg-white space-y-6'
      }
    >
      <div className={isA4 ? 'space-y-7' : 'space-y-6'}>
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#E4E7EC]">
          <div className="flex items-start gap-3.5">
            {settings.invoiceShowLogo && settings.logoUrl && (
              <img
                src={settings.logoUrl}
                alt={`Logo ${settings.businessName}`}
                className={
                  isA4
                    ? 'w-14 h-14 rounded-lg object-contain shrink-0 border border-[#F2F4F7] p-0.5'
                    : 'w-12 h-12 rounded-lg object-contain shrink-0 border border-[#F2F4F7] p-0.5'
                }
              />
            )}
            <div>
              <p
                className={`font-display font-bold text-[#111827] leading-tight ${
                  isA4 ? 'text-[21px]' : 'text-[19px]'
                }`}
              >
                {settings.businessName}
              </p>
              <p className="text-[12.5px] text-[#6B7280] mt-1 max-w-sm leading-relaxed">
                {settings.address}
              </p>
              <p className="text-[12px] text-[#6B7280] mt-0.5 tabular-nums">
                {settings.phone}
                {settings.email ? ` · ${settings.email}` : ''}
              </p>
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <p
              className={`font-display font-bold tracking-tight text-[#0F5132] ${
                isA4 ? 'text-[26px]' : 'text-[22px]'
              }`}
            >
              INVOICE
            </p>
            <p className="font-mono text-[13.5px] tabular-nums font-semibold text-[#111827] mt-0.5">
              {invoiceNo}
            </p>
            <p
              className={`text-[12px] font-medium mt-1 ${
                isPaid ? 'text-[#15803D]' : 'text-[#B45309]'
              }`}
            >
              {isPaid
                ? 'Lunas'
                : order.paymentType === 'sebagian'
                ? 'Status: Sebagian'
                : `Status: ${order.status}`}
            </p>
          </div>
        </div>

        {/* Bill To & Order Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-[13px]">
          <div className="space-y-1">
            <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#6B7280] mb-1">
              Nama Pemesan
            </p>
            <p className="text-[14px] font-semibold text-[#111827]">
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

          <dl className="space-y-1.5 sm:text-right">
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
                <th className="py-3 px-4">Deskripsi Menu</th>
                <th className="py-3 px-3 text-center w-16">Qty</th>
                <th className="py-3 px-3 text-right w-32">Harga</th>
                <th className="py-3 px-4 text-right w-36">Jumlah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7]">
              {order.items.map((item, idx) => {
                const packageContents = resolveOrderItemPackageContents(item, packages);
                return (
                  <tr key={`${item.menuItemId}-${idx}`}>
                    <td className="py-3 px-4 align-top">
                      <p className="font-medium text-[#111827]">{item.name}</p>
                      {packageContents.length > 0 && (
                        <ul className="mt-1.5 pl-3 border-l-2 border-[#E4E7EC] space-y-0.5 text-[12px] text-[#4B5563]">
                          {packageContents.map((sub, sIdx) => (
                            <li key={`${sub.menuItemId}-${sIdx}`}>
                              {sub.qty}× {sub.name}
                            </li>
                          ))}
                        </ul>
                      )}
                      {item.note && <p className="text-[11.5px] text-[#6B7280] mt-1">{item.note}</p>}
                    </td>
                    <td className="py-3 px-3 text-center align-top font-mono tabular-nums text-[#4B5563]">
                      {item.qty}
                    </td>
                    <td className="py-3 px-3 text-right align-top font-mono tabular-nums text-[#4B5563]">
                      {formatRupiah(item.price)}
                    </td>
                    <td className="py-3 px-4 text-right align-top font-mono tabular-nums font-medium text-[#111827]">
                      {formatRupiah(item.price * item.qty)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="flex flex-col sm:flex-row justify-between gap-6 items-start">
          {/* Bank Info & Settlement Info */}
          <div className="text-[12.5px] space-y-2.5 flex-1 min-w-0">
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
            {hasSettlementInfo && (
              <div className="p-3.5 rounded-lg bg-[#ECFDF5]/60 border border-[#A7F3D0] space-y-1.5">
                <p className="font-semibold text-[#0F5132]">Informasi Pelunasan</p>
                <dl className="space-y-1 text-[12.5px]">
                  {order.settlementAmount !== undefined && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-[#4B5563] shrink-0">Nominal</dt>
                      <dd className="font-mono tabular-nums font-semibold text-[#111827]">
                        {formatRupiah(order.settlementAmount)}
                      </dd>
                    </div>
                  )}
                  {order.settlementDate && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-[#4B5563] shrink-0">Tanggal Pelunasan</dt>
                      <dd className="tabular-nums font-medium text-[#111827]">
                        {formatShortDate(order.settlementDate)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#4B5563] shrink-0">Keterangan</dt>
                    <dd className="text-[#111827] text-right">
                      {order.settlementNote?.trim() || '-'}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
            {settings.invoiceTerms && (
              <p className="text-[12px] text-[#6B7280] leading-relaxed pt-1">
                {settings.invoiceTerms}
              </p>
            )}
          </div>

          {/* Summary Numbers */}
          <dl className="w-full sm:w-68 space-y-1.5 text-[13px] shrink-0">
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
      </div>

      {/* Signature */}
      {settings.invoiceShowSignature && (
        <div className={isA4 ? 'pt-10 flex justify-end' : 'pt-4 flex justify-end'}>
          <div className="text-center w-52">
            <p className="text-[12px] text-[#6B7280]">Hormat kami,</p>
            <div className="h-14 border-b border-[#D0D5DD] my-1" />
            <p className="text-[13px] font-semibold text-[#111827]">
              {order.cashierName || settings.businessName}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
