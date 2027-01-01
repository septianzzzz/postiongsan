import { useEffect, useState } from 'react';
import type { GlobalSettings } from '../types';
import { formatRupiah, formatShortDate, getTodayIso } from '../utils/format';
import { SYSTEM_CODE_PREFIXES } from '../utils/codeGenerator';

interface PengaturanInvoicePageProps {
  settings: GlobalSettings;
  activeUserName: string;
  onSaveSettings: (next: GlobalSettings) => void;
}

export function PengaturanInvoicePage({
  settings,
  activeUserName,
  onSaveSettings,
}: PengaturanInvoicePageProps) {
  const [draft, setDraft] = useState<GlobalSettings>(settings);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const update = <K extends keyof GlobalSettings>(key: K, value: GlobalSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...draft,
      invoicePrefix: SYSTEM_CODE_PREFIXES.invoice,
    });
  };

  const today = getTodayIso();
  const sampleInvoiceNo = `${SYSTEM_CODE_PREFIXES.invoice}-0001`;

  return (
    <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Settings Column */}
      <div className="xl:col-span-7 space-y-6 min-w-0">
        {/* Penomoran Invoice */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E4E7EC] pb-3.5">
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Format Nomor Invoice
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-0.5">
              Mengatur format tagihan formal yang dicetak terpisah dari struk kasir.
            </p>
          </div>

          <div className="max-w-xs">
            <label htmlFor="inv-prefix" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Awalan Nomor Invoice <span className="text-[11px] font-normal text-[#6B7280]">(Otomatis)</span>
            </label>
            <input
              id="inv-prefix"
              type="text"
              value={SYSTEM_CODE_PREFIXES.invoice}
              readOnly
              aria-readonly="true"
              title="Kode dibuat otomatis oleh sistem dan tidak dapat diubah"
              className="w-full h-10 px-3 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] text-[#6B7280] font-mono text-[14px] cursor-not-allowed focus:outline-none"
            />
            <p className="text-[11.5px] text-[#6B7280] mt-1">
              Dikelola otomatis oleh sistem untuk mencegah kesamaan kode.
            </p>
          </div>
        </section>

        {/* Informasi Rekening & Syarat */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E4E7EC] pb-3.5">
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Rekening Pembayaran &amp; Catatan
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-0.5">
              Ditampilkan pada bagian bawah invoice untuk pembayaran transfer / katering.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="inv-bank" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Nama Bank
              </label>
              <input
                id="inv-bank"
                type="text"
                value={draft.invoiceBankName}
                onChange={(e) => update('invoiceBankName', e.target.value)}
                placeholder="BCA / Mandiri"
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="inv-account" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Nomor Rekening
              </label>
              <input
                id="inv-account"
                type="text"
                value={draft.invoiceBankAccount}
                onChange={(e) => update('invoiceBankAccount', e.target.value)}
                placeholder="0000-0000-0000"
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="inv-holder" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Atas Nama
              </label>
              <input
                id="inv-holder"
                type="text"
                value={draft.invoiceBankHolder}
                onChange={(e) => update('invoiceBankHolder', e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="inv-terms" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Syarat / Catatan Pembayaran
            </label>
            <textarea
              id="inv-terms"
              rows={2}
              value={draft.invoiceTerms}
              onChange={(e) => update('invoiceTerms', e.target.value)}
              className="w-full p-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
        </section>

        {/* Opsi Tampilan */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E4E7EC] pb-3.5">
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Komponen Invoice
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draft.invoiceShowLogo}
                onChange={(e) => update('invoiceShowLogo', e.target.checked)}
                className="w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
              />
              <span className="text-[13.5px] text-[#111827]">Tampilkan logo usaha</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draft.invoiceShowTax}
                onChange={(e) => update('invoiceShowTax', e.target.checked)}
                className="w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
              />
              <span className="text-[13.5px] text-[#111827]">Tampilkan rincian pajak</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draft.invoiceShowBankInfo}
                onChange={(e) => update('invoiceShowBankInfo', e.target.checked)}
                className="w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
              />
              <span className="text-[13.5px] text-[#111827]">Tampilkan info rekening</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draft.invoiceShowSignature}
                onChange={(e) => update('invoiceShowSignature', e.target.checked)}
                className="w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
              />
              <span className="text-[13.5px] text-[#111827]">Tampilkan kolom tanda tangan</span>
            </label>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
          >
            Simpan Pengaturan Invoice
          </button>
        </div>
      </div>

      {/* Right Live Preview Column */}
      <aside className="xl:col-span-5 xl:sticky xl:top-20 min-w-0">
        <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[#E4E7EC] bg-[#F8F9FA]">
            <p className="text-[12.5px] font-semibold text-[#4B5563]">Pratinjau Langsung Invoice</p>
          </div>

          <div className="p-5 space-y-4 text-[12px]">
            <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#E4E7EC]">
              <div className="flex items-start gap-2.5 min-w-0">
                {draft.invoiceShowLogo && draft.logoUrl && (
                  <img
                    src={draft.logoUrl}
                    alt=""
                    className="w-9 h-9 rounded object-contain shrink-0 border border-[#F2F4F7]"
                  />
                )}
                <div className="min-w-0">
                  <p className="font-display text-[14px] font-bold text-[#111827] truncate">
                    {draft.businessName}
                  </p>
                  <p className="text-[11px] text-[#6B7280] truncate">{draft.address}</p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-display text-[15px] font-bold text-[#0F5132]">INVOICE</p>
                <p className="font-mono text-[11px] text-[#111827] tabular-nums">
                  {sampleInvoiceNo}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-[11.5px]">
              <div className="space-y-0.5">
                <p className="text-[#6B7280]">Nama Pemesan:</p>
                <p className="font-semibold text-[#111827]">Nama Pelanggan</p>
                <p className="text-[#4B5563] tabular-nums">No. WA: -</p>
                <p className="text-[#4B5563]">Lokasi: -</p>
              </div>
              <dl className="space-y-0.5 text-right tabular-nums">
                <div className="flex justify-end gap-2">
                  <dt className="text-[#6B7280]">Tanggal Pesanan:</dt>
                  <dd className="text-[#111827]">{formatShortDate(today)}</dd>
                </div>
                <div className="flex justify-end gap-2">
                  <dt className="text-[#6B7280]">Jam Pesanan:</dt>
                  <dd className="text-[#111827]">--:--</dd>
                </div>
                <div className="flex justify-end gap-2">
                  <dt className="text-[#6B7280]">Jenis:</dt>
                  <dd className="text-[#111827]">-</dd>
                </div>
                <div className="flex justify-end gap-2">
                  <dt className="text-[#6B7280]">Jumlah Item:</dt>
                  <dd className="font-mono text-[#111827]">0 item</dd>
                </div>
              </dl>
            </div>

            <div className="border border-[#E4E7EC] rounded-lg divide-y divide-[#F2F4F7]">
              <div className="flex justify-between px-3 py-2 bg-[#F8F9FA] font-semibold text-[#4B5563]">
                <span>Deskripsi Menu</span>
                <span>Jumlah</span>
              </div>
              <div className="flex justify-between px-3 py-2 text-[#6B7280]">
                <span>Item pesanan akan tampil di sini</span>
                <span className="font-mono tabular-nums">{formatRupiah(0)}</span>
              </div>
            </div>

            <div className="space-y-1 text-right">
              <p className="text-[#6B7280]">
                Subtotal:{' '}
                <span className="font-mono tabular-nums text-[#111827] ml-2">
                  {formatRupiah(0)}
                </span>
              </p>
              {draft.invoiceShowTax && (
                <p className="text-[#6B7280]">
                  Pajak ({draft.taxPercent}%):{' '}
                  <span className="font-mono tabular-nums text-[#111827] ml-2">
                    {formatRupiah(0)}
                  </span>
                </p>
              )}
              <p className="text-[13.5px] font-semibold text-[#0F5132] pt-1 border-t border-[#E4E7EC]">
                Total:{' '}
                <span className="font-mono tabular-nums ml-2">
                  {formatRupiah(0)}
                </span>
              </p>
            </div>

            {draft.invoiceShowBankInfo && draft.invoiceBankAccount && (
              <div className="p-2.5 rounded-lg bg-[#F8F9FA] border border-[#E4E7EC] text-[11px] text-[#4B5563]">
                Transfer {draft.invoiceBankName}:{' '}
                <span className="font-mono font-semibold text-[#111827]">
                  {draft.invoiceBankAccount}
                </span>{' '}
                ({draft.invoiceBankHolder})
              </div>
            )}

            {draft.invoiceTerms && (
              <p className="text-[11px] text-[#6B7280] leading-relaxed">{draft.invoiceTerms}</p>
            )}

            {draft.invoiceShowSignature && (
              <div className="pt-2 flex justify-end">
                <div className="text-center w-36">
                  <div className="h-8 border-b border-[#D0D5DD] mb-1" />
                  <p className="font-semibold text-[#111827] text-[11.5px]">
                    {activeUserName || draft.businessName}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>
    </form>
  );
}
