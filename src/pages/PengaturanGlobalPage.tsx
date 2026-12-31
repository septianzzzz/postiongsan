import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import type { GlobalSettings, RouteKey } from '../types';
import { useDialog } from '../components/ConfirmDialog';

interface PengaturanGlobalPageProps {
  settings: GlobalSettings;
  onSaveSettings: (next: GlobalSettings) => void;
  onResetDefault: () => void;
  onNavigate: (route: RouteKey) => void;
}

const MAX_LOGO_BYTES = 300 * 1024; // 300 KB agar aman di dokumen Firestore

export function PengaturanGlobalPage({
  settings,
  onSaveSettings,
  onResetDefault,
  onNavigate,
}: PengaturanGlobalPageProps) {
  const { confirm, alert } = useDialog();
  const [draft, setDraft] = useState<GlobalSettings>(settings);
  const [logoError, setLogoError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const update = <K extends keyof GlobalSettings>(key: K, value: GlobalSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setLogoError('File harus berupa gambar (PNG, JPG, WebP, atau SVG).');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError('Ukuran logo maksimal 300 KB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoError('');
        update('logoUrl', reader.result);
      }
    };
    reader.onerror = () => {
      setLogoError('Gagal membaca file gambar. Silakan coba lagi.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.businessName.trim()) {
      void alert({
        title: 'Nama Usaha Wajib Diisi',
        message: 'Mohon isi nama usaha sebelum menyimpan pengaturan global.',
        tone: 'warning',
      });
      return;
    }
    onSaveSettings({
      ...draft,
      businessName: draft.businessName.trim(),
      taxPercent: Math.max(0, Math.min(100, Number(draft.taxPercent) || 0)),
      serviceChargePercent: Math.max(0, Math.min(100, Number(draft.serviceChargePercent) || 0)),
    });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-4xl space-y-6">
      {/* Profil Usaha */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-5">
        <div className="border-b border-[#E4E7EC] pb-3.5">
          <h2 className="font-display text-[16px] font-semibold text-[#111827]">Profil Usaha</h2>
          <p className="text-[13px] text-[#6B7280] mt-0.5">
            Informasi ini ditampilkan pada panel navigasi dan struk pesanan pelanggan.
          </p>
        </div>

        {/* Upload Logo Usaha */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-[#F2F4F7]">
          <div className="w-20 h-20 rounded-xl border border-[#E4E7EC] bg-[#F8F9FA] flex items-center justify-center overflow-hidden shrink-0">
            {draft.logoUrl ? (
              <img
                src={draft.logoUrl}
                alt={`Logo ${draft.businessName || 'usaha'}`}
                className="w-full h-full object-contain p-1.5"
              />
            ) : (
              <ImageIcon className="w-6 h-6 text-[#9CA3AF]" strokeWidth={1.6} />
            )}
          </div>
          <div className="space-y-2 min-w-0">
            <div>
              <p className="text-[13.5px] font-medium text-[#111827]">Logo Usaha</p>
              <p className="text-[12.5px] text-[#6B7280]">
                Format PNG, JPG, WebP, atau SVG · Maksimal 300 KB.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleLogoFileChange}
                className="sr-only"
                aria-label="Upload logo usaha"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#111827] transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{draft.logoUrl ? 'Ganti Logo' : 'Upload Logo'}</span>
              </button>
              {draft.logoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    void confirm({
                      title: 'Hapus Logo Usaha?',
                      message:
                        'Logo akan dihapus dari tampilan pratinjau. Klik Simpan Pengaturan Global untuk menyimpan perubahan.',
                      confirmLabel: 'Ya, Hapus Logo',
                      tone: 'danger',
                    }).then((ok) => {
                      if (ok) {
                        update('logoUrl', undefined);
                        setLogoError('');
                      }
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[#BE123C] hover:bg-[#FFF1F2] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              )}
            </div>
            {logoError && (
              <p role="alert" className="text-[12.5px] font-medium text-[#BE123C]">
                {logoError}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sg-name" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Nama Usaha
            </label>
            <input
              id="sg-name"
              type="text"
              required
              value={draft.businessName}
              onChange={(e) => update('businessName', e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="sg-tagline" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Deskripsi Singkat
            </label>
            <input
              id="sg-tagline"
              type="text"
              value={draft.tagline}
              onChange={(e) => update('tagline', e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="sg-phone" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Nomor Telepon
            </label>
            <input
              id="sg-phone"
              type="tel"
              value={draft.phone}
              onChange={(e) => update('phone', e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] tabular-nums focus:border-[#0F5132] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="sg-email" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Email Usaha
            </label>
            <input
              id="sg-email"
              type="email"
              value={draft.email}
              onChange={(e) => update('email', e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="sg-address" className="block text-[13px] font-medium text-[#374151] mb-1.5">
            Alamat Outlet
          </label>
          <textarea
            id="sg-address"
            rows={2}
            value={draft.address}
            onChange={(e) => update('address', e.target.value)}
            className="w-full p-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="sg-footer" className="block text-[13px] font-medium text-[#374151] mb-1.5">
            Catatan Bawah Struk
          </label>
          <input
            id="sg-footer"
            type="text"
            value={draft.receiptFooter}
            onChange={(e) => update('receiptFooter', e.target.value)}
            className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
          />
        </div>
      </section>

      {/* Pajak & Biaya Layanan */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-[#E4E7EC] pb-3.5">
          <h2 className="font-display text-[16px] font-semibold text-[#111827]">
            Pajak &amp; Biaya Layanan
          </h2>
          <p className="text-[13px] text-[#6B7280] mt-0.5">
            Tarif bawaan yang diterapkan ke Point of Sale, Input Pesanan, struk, dan invoice.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
          <div>
            <label htmlFor="sg-tax" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Pajak / PPN (%)
            </label>
            <input
              id="sg-tax"
              type="number"
              min={0}
              max={100}
              value={draft.taxPercent}
              onChange={(e) => update('taxPercent', Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="sg-service" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Service Charge (%)
            </label>
            <input
              id="sg-service"
              type="number"
              min={0}
              max={100}
              value={draft.serviceChargePercent}
              onChange={(e) => update('serviceChargePercent', Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Shortcut ke Submenu Terkait */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6">
        <h2 className="font-display text-[15.5px] font-semibold text-[#111827]">
          Pengaturan Operasional Lainnya
        </h2>
        <p className="text-[13px] text-[#6B7280] mt-1">
          Pengaturan kasir dan pesanan lainnya dapat diakses melalui submenu berikut.
        </p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('pengaturan-pos')}
            className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#111827] transition-colors cursor-pointer"
          >
            Buka Pengaturan Point of Sale
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pengaturan-pesanan')}
            className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#111827] transition-colors cursor-pointer"
          >
            Buka Pengaturan Pesanan
          </button>
        </div>
      </section>

      {/* Info Penyimpanan Cloud Firestore */}
      <div className="px-5 py-4 rounded-xl bg-[#F2F4F7] border border-[#E4E7EC]">
        <p className="text-[13px] text-[#374151] leading-relaxed">
          Seluruh pengaturan usaha dan data transaksi disinkronkan langsung ke{' '}
          <strong>Cloud Firestore</strong> pada proyek Firebase yang terhubung.
        </p>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={onResetDefault}
          className="px-4 py-2.5 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13.5px] font-medium text-[#374151] transition-colors cursor-pointer"
        >
          Reset Pengaturan
        </button>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
        >
          Simpan Pengaturan Global
        </button>
      </div>
    </form>
  );
}
