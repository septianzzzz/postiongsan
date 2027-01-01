import { useState } from 'react';
import { Download, Printer } from 'lucide-react';
import type { EventRecord, GlobalSettings, Order, PackageRecord } from '../types';
import { downloadInvoicePdf } from '../utils/invoicePdf';
import { InvoiceDocument, formatInvoiceNumber } from './InvoiceDocument';

interface PublicInvoicePageProps {
  order: Order | undefined;
  orderId: string;
  loading: boolean;
  settings: GlobalSettings;
  events: EventRecord[];
  packages?: PackageRecord[];
}

export function PublicInvoicePage({
  order,
  orderId,
  loading,
  settings,
  events,
  packages,
}: PublicInvoicePageProps) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const invoiceNo = order ? formatInvoiceNumber(order.code, settings.invoicePrefix) : '';

  const handleDownloadPdf = async () => {
    if (!order || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadInvoicePdf(order, settings, events, packages);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePrint = () => {
    if (!order) return;
    const prevTitle = document.title;
    document.title = `Invoice-${invoiceNo}`;
    window.print();
    window.setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  };

  return (
    <div className="min-h-screen bg-[#F2F4F7] print:bg-white flex flex-col">
      {/* Toolbar Aksi Publik (disembunyikan saat cetak) */}
      <header className="sticky top-0 z-20 bg-white border-b border-[#E4E7EC] print:hidden">
        <div className="max-w-[210mm] mx-auto px-4 sm:px-0 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {settings.invoiceShowLogo && settings.logoUrl && (
              <img
                src={settings.logoUrl}
                alt={`Logo ${settings.businessName}`}
                className="w-8 h-8 rounded-md object-contain border border-[#E4E7EC] p-0.5 shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="font-display text-[14.5px] font-semibold text-[#111827] truncate">
                {settings.businessName}
              </p>
              {invoiceNo && (
                <p className="text-[12px] font-mono tabular-nums text-[#6B7280]">{invoiceNo}</p>
              )}
            </div>
          </div>

          {order && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F8F9FA] disabled:opacity-60 text-[13px] font-medium text-[#374151] transition-colors cursor-pointer"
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
            </div>
          )}
        </div>
      </header>

      {/* Lembar Halaman A4 Penuh */}
      <main className="flex-1 py-6 sm:py-10 px-3 sm:px-6 print:p-0 flex justify-center">
        {loading ? (
          <div className="w-full max-w-[210mm] min-h-[297mm] bg-white border border-[#E4E7EC] shadow-sm flex items-center justify-center p-8">
            <p className="text-[14px] text-[#6B7280]">Memuat data invoice...</p>
          </div>
        ) : !order ? (
          <div className="w-full max-w-[210mm] min-h-[297mm] bg-white border border-[#E4E7EC] shadow-sm flex flex-col items-center justify-center p-8 text-center space-y-2">
            <p className="text-[16px] font-semibold text-[#111827]">Invoice Tidak Ditemukan</p>
            <p className="text-[13.5px] text-[#6B7280] max-w-md">
              Invoice dengan ID <code className="font-mono text-[#111827]">{orderId}</code> tidak
              ditemukan atau telah dihapus.
            </p>
          </div>
        ) : (
          <article
            aria-label={`Invoice ${invoiceNo}`}
            className="w-full max-w-[210mm] min-h-[297mm] bg-white border border-[#E4E7EC] shadow-sm print:shadow-none print:border-0 print:max-w-none print:w-full print:min-h-0 flex flex-col"
          >
            <InvoiceDocument
              order={order}
              settings={settings}
              events={events}
              packages={packages}
              variant="a4"
            />
          </article>
        )}
      </main>
    </div>
  );
}
