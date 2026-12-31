import { useState } from 'react';
import { Check, Copy, Download, FileText, MessageCircle, Printer, X } from 'lucide-react';
import type { EventRecord, GlobalSettings, Order } from '../types';
import { formatRupiah, formatShortDate } from '../utils/format';
import { downloadInvoicePdf } from '../utils/invoicePdf';
import { getOrderInvoiceSlug, getPublicInvoiceUrl } from '../utils/invoiceSlug';
import { InvoiceDocument, formatInvoiceNumber } from './InvoiceDocument';

export { formatInvoiceNumber };

interface InvoiceModalProps {
  order: Order | null;
  settings: GlobalSettings;
  events: EventRecord[];
  onClose: () => void;
  onSwitchToReceipt?: (order: Order) => void;
}

export function InvoiceModal({
  order,
  settings,
  events,
  onClose,
  onSwitchToReceipt,
}: InvoiceModalProps) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  if (!order) return null;

  const invoiceNo = formatInvoiceNumber(order.code, settings.invoicePrefix);
  const invoiceSlug = getOrderInvoiceSlug(order, settings.invoicePrefix);
  const publicUrl = getPublicInvoiceUrl(order, settings.invoicePrefix);
  const isPaid = order.status === 'Selesai';

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadInvoicePdf(order, settings, events);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePrint = () => {
    const prevTitle = document.title;
    document.title = `Invoice-${invoiceNo}`;
    window.print();
    window.setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Abaikan jika clipboard diblokir browser
    }
  };

  const handleWhatsAppShare = () => {
    const message = `Halo *${order.customerName || 'Pelanggan'}*, berikut link pratinjau invoice Anda dari *${settings.businessName}*:

📄 *Invoice*: ${invoiceNo}
📅 *Tanggal*: ${formatShortDate(order.date)} ${order.time}
💰 *Total*: ${formatRupiah(order.total)}
Status: *${isPaid ? 'Lunas' : order.status}*

🔗 Akses Invoice Publik:
${publicUrl}

${settings.invoiceBankAccount ? `💳 Transfer ke: ${settings.invoiceBankName} - *${settings.invoiceBankAccount}* (a.n. ${settings.invoiceBankHolder})\n\n` : ''}_Terima kasih telah memesan di ${settings.businessName}!_`;

    const cleanPhone = (order.customerPhone || '').replace(/[^0-9]/g, '');
    const waUrl = cleanPhone
      ? `https://wa.me/${cleanPhone.startsWith('0') ? `62${cleanPhone.slice(1)}` : cleanPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;

    window.open(waUrl, '_blank');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label={`Invoice ${invoiceNo}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden print:max-w-none print:border-0 print:rounded-none print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Chrome */}
        <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-3 bg-[#F8F9FA] print:hidden">
          <div className="min-w-0">
            <h2 className="font-display text-[15.5px] font-semibold text-[#111827]">
              Pratinjau Invoice
            </h2>
            <p className="text-[12px] font-mono tabular-nums text-[#6B7280] truncate">
              {invoiceNo} · /{invoiceSlug}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup invoice"
            className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#E4E7EC] hover:text-[#111827] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Invoice Document Body */}
        <div className="max-h-[72vh] overflow-y-auto print:max-h-none print:overflow-visible">
          <InvoiceDocument order={order} settings={settings} events={events} variant="modal" />
        </div>

        {/* Modal Footer Actions */}
        <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2.5 print:hidden">
          {onSwitchToReceipt ? (
            <button
              type="button"
              onClick={() => onSwitchToReceipt(order)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>Lihat Struk</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] transition-colors cursor-pointer"
            >
              {copiedLink ? (
                <Check className="w-4 h-4 text-[#16A34A]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copiedLink ? 'Tersalin' : 'Salin Link'}</span>
            </button>
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#15803D] transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 text-[#16A34A]" />
              <span>Kirim WhatsApp</span>
            </button>
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] disabled:opacity-60 text-[13px] font-medium text-[#374151] transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{downloadingPdf ? 'Mengunduh...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] transition-colors cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
