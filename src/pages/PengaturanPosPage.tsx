import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { GlobalSettings, OrderType, PaymentMethod, RouteKey } from '../types';
import { SYSTEM_CODE_PREFIXES } from '../utils/codeGenerator';

interface PengaturanPosPageProps {
  settings: GlobalSettings;
  onSaveSettings: (next: GlobalSettings) => void;
  onNavigate?: (route: RouteKey) => void;
}

const ALL_PAYMENT_METHODS: PaymentMethod[] = ['Tunai', 'QRIS', 'Transfer Bank', 'Kartu Debit'];

export function PengaturanPosPage({
  settings,
  onSaveSettings,
  onNavigate,
}: PengaturanPosPageProps) {
  const [draft, setDraft] = useState<GlobalSettings>(settings);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const update = <K extends keyof GlobalSettings>(key: K, value: GlobalSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const togglePaymentMethod = (method: PaymentMethod) => {
    setDraft((prev) => {
      const exists = prev.enabledPaymentMethods.includes(method);
      if (exists && prev.enabledPaymentMethods.length <= 1) {
        return prev;
      }
      return {
        ...prev,
        enabledPaymentMethods: exists
          ? prev.enabledPaymentMethods.filter((m) => m !== method)
          : [...prev.enabledPaymentMethods, method],
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...draft,
      orderCodePrefix: SYSTEM_CODE_PREFIXES.posOrder,
    });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-4xl space-y-6">
      {/* Konfigurasi Transaksi */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-[#E4E7EC] pb-3.5">
          <h2 className="font-display text-[16px] font-semibold text-[#111827]">
            Konfigurasi Transaksi
          </h2>
          <p className="text-[13px] text-[#6B7280] mt-0.5">
            Perubahan awalan kode dan jenis pesanan bawaan langsung diterapkan ke POS.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
          <div>
            <label htmlFor="pos-cfg-prefix" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Awalan Kode Pesanan <span className="text-[11px] font-normal text-[#6B7280]">(Otomatis)</span>
            </label>
            <input
              id="pos-cfg-prefix"
              type="text"
              value={SYSTEM_CODE_PREFIXES.posOrder}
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
            <label htmlFor="pos-cfg-default-type" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Jenis Pesanan Bawaan
            </label>
            <select
              id="pos-cfg-default-type"
              value={draft.defaultOrderType}
              onChange={(e) => update('defaultOrderType', e.target.value as OrderType)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="dine_in">Dine In</option>
              <option value="take_away">Take Away</option>
            </select>
          </div>
        </div>

        <div className="pt-2 space-y-3">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.autoPrintReceipt}
              onChange={(e) => update('autoPrintReceipt', e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
            />
            <span>
              <span className="block text-[13.5px] font-medium text-[#111827]">
                Tampilkan struk otomatis setelah menyimpan pesanan di POS
              </span>
              <span className="block text-[12.5px] text-[#6B7280]">
                Membuka pratinjau struk agar kasir dapat langsung mencetak atau memeriksa rincian.
              </span>
            </span>
          </label>
        </div>
      </section>

      {/* Metode Pembayaran Aktif */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-[#E4E7EC] pb-3.5">
          <h2 className="font-display text-[16px] font-semibold text-[#111827]">
            Metode Pembayaran di Kasir
          </h2>
          <p className="text-[13px] text-[#6B7280] mt-0.5">
            Pilih metode pembayaran yang dapat digunakan saat menyelesaikan transaksi (minimal satu aktif).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ALL_PAYMENT_METHODS.map((method) => {
            const checked = draft.enabledPaymentMethods.includes(method);
            const isLastEnabled = checked && draft.enabledPaymentMethods.length <= 1;
            return (
              <label
                key={method}
                className={`flex items-center gap-3 p-3.5 rounded-lg border transition-colors cursor-pointer select-none ${
                  checked
                    ? 'border-[#C6DED0] bg-[#EBF3EE]/50'
                    : 'border-[#E4E7EC] bg-white hover:bg-[#F8F9FA]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={isLastEnabled}
                  onChange={() => togglePaymentMethod(method)}
                  className="w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
                />
                <span className="text-[13.5px] font-medium text-[#111827]">{method}</span>
              </label>
            );
          })}
        </div>
      </section>

      {/* Opsi Layar Kasir POS */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-[#E4E7EC] pb-3.5">
          <h2 className="font-display text-[16px] font-semibold text-[#111827]">
            Perilaku Layar Kasir POS
          </h2>
          <p className="text-[13px] text-[#6B7280] mt-0.5">
            Atur tampilan menu dan potongan harga yang tersedia pada halaman Point of Sale.
          </p>
        </div>

        <div className="space-y-3">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.showUnavailableInPos}
              onChange={(e) => update('showUnavailableInPos', e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
            />
            <span>
              <span className="block text-[13.5px] font-medium text-[#111827]">
                Tampilkan menu berstatus Habis di Point of Sale
              </span>
              <span className="block text-[12.5px] text-[#6B7280]">
                Menu tetap terlihat nonaktif sehingga kasir mudah menginformasikan ke pelanggan.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.allowDiscountInPos}
              onChange={(e) => update('allowDiscountInPos', e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
            />
            <span>
              <span className="block text-[13.5px] font-medium text-[#111827]">
                Izinkan kasir memasukkan diskon pada formulir POS
              </span>
              <span className="block text-[12.5px] text-[#6B7280]">
                Menampilkan atau menyembunyikan kolom potongan nominal (Rp) di keranjang kasir.
              </span>
            </span>
          </label>
        </div>
      </section>

      {onNavigate && (
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Pengaturan Nomor Meja
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-0.5">
              Kelola daftar nomor meja, kapasitas kursi, dan status reservasi yang mengunci pilihan meja di kasir POS.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pengaturan-meja')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13.5px] font-medium text-[#111827] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Buka Pengaturan Meja</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      )}

      <div className="flex justify-end pt-1">
        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
        >
          Simpan Pengaturan POS
        </button>
      </div>
    </form>
  );
}
