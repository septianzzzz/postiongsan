import { useEffect, useState } from 'react';
import type { GlobalSettings, OrderStatus, OrderType } from '../types';
import { SYSTEM_CODE_PREFIXES } from '../utils/codeGenerator';

interface PengaturanPesananPageProps {
  settings: GlobalSettings;
  onSaveSettings: (next: GlobalSettings) => void;
}

const DEFAULT_STATUS_OPTIONS: OrderStatus[] = ['Menunggu', 'Diproses', 'Selesai'];

export function PengaturanPesananPage({ settings, onSaveSettings }: PengaturanPesananPageProps) {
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
      orderInputCodePrefix: SYSTEM_CODE_PREFIXES.inputOrder,
    });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-4xl space-y-6">
      {/* Alur & Nilai Bawaan Pesanan */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-[#E4E7EC] pb-3.5">
          <h2 className="font-display text-[16px] font-semibold text-[#111827]">
            Nilai Bawaan Pesanan
          </h2>
          <p className="text-[13px] text-[#6B7280] mt-0.5">
            Tentukan status awal dan jenis layanan bawaan saat membuat pesanan baru melalui Input Pesanan.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="ord-cfg-prefix" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Awalan Kode Pesanan <span className="text-[11px] font-normal text-[#6B7280]">(Otomatis)</span>
            </label>
            <input
              id="ord-cfg-prefix"
              type="text"
              value={SYSTEM_CODE_PREFIXES.inputOrder}
              readOnly
              aria-readonly="true"
              title="Kode dibuat otomatis oleh sistem dan tidak dapat diubah"
              className="w-full h-10 px-3 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] text-[#6B7280] font-mono text-[14px] cursor-not-allowed focus:outline-none"
            />
            <p className="text-[11.5px] text-[#6B7280] mt-1">
              Dikelola otomatis oleh sistem untuk mencegah kesamaan kode.
            </p>
          </div>
          <div>
            <label htmlFor="ord-cfg-status" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Status Awal Input Pesanan
            </label>
            <select
              id="ord-cfg-status"
              value={draft.defaultOrderStatus}
              onChange={(e) => update('defaultOrderStatus', e.target.value as OrderStatus)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              {DEFAULT_STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ord-cfg-type" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Jenis Pesanan Bawaan
            </label>
            <select
              id="ord-cfg-type"
              value={draft.defaultOrderType}
              onChange={(e) => update('defaultOrderType', e.target.value as OrderType)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="dine_in">Dine In</option>
              <option value="take_away">Take Away</option>
            </select>
          </div>
        </div>
      </section>

      {/* Validasi Formulir Pesanan */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-[#E4E7EC] pb-3.5">
          <h2 className="font-display text-[16px] font-semibold text-[#111827]">
            Aturan Formulir Pesanan
          </h2>
          <p className="text-[13px] text-[#6B7280] mt-0.5">
            Atur kolom wajib dan opsi tambahan pada formulir Point of Sale serta Input Pesanan.
          </p>
        </div>

        <div className="space-y-3.5">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.requireTableForDineIn}
              onChange={(e) => update('requireTableForDineIn', e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
            />
            <span>
              <span className="block text-[13.5px] font-medium text-[#111827]">
                Wajib isi Nomor Meja untuk pesanan Dine In
              </span>
              <span className="block text-[12.5px] text-[#6B7280]">
                Mencegah penyimpanan pesanan makan di tempat tanpa mencantumkan nomor meja.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.requirePhoneInOrder}
              onChange={(e) => update('requirePhoneInOrder', e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
            />
            <span>
              <span className="block text-[13.5px] font-medium text-[#111827]">
                Wajib isi Nomor Telepon / WhatsApp di Input Pesanan
              </span>
              <span className="block text-[12.5px] text-[#6B7280]">
                Membantu konfirmasi pengantaran atau pengambilan pesanan manual.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.enableEventLinking}
              onChange={(e) => update('enableEventLinking', e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
            />
            <span>
              <span className="block text-[13.5px] font-medium text-[#111827]">
                Aktifkan pilihan kaitkan pesanan ke Event
              </span>
              <span className="block text-[12.5px] text-[#6B7280]">
                Menampilkan dropdown Event pada Point of Sale dan Input Pesanan agar masuk ke Rekap Event.
              </span>
            </span>
          </label>
        </div>
      </section>

      <div className="flex justify-end pt-1">
        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
        >
          Simpan Pengaturan Pesanan
        </button>
      </div>
    </form>
  );
}
