import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FolderOpen,
  Image as ImageIcon,
  MessageSquare,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { GlobalSettings, RouteKey } from '../types';
import { useDialog } from '../components/ConfirmDialog';
import { FileBrowserPickerModal } from '../components/FileBrowserPickerModal';
import {
  readFileAsLocalDataUrl,
  uploadImageToFileBrowser,
  validateImageFile,
} from '../utils/filebrowserStorage';
import {
  DEFAULT_WHATSAPP_MESSAGE_FORMAT,
  WHATSAPP_VARIABLE_TAGS,
  generateSampleWhatsAppMessage,
} from '../utils/whatsappMessage';

interface PengaturanGlobalPageProps {
  settings: GlobalSettings;
  onSaveSettings: (next: GlobalSettings) => void;
  onResetDefault: () => void;
  onNavigate: (route: RouteKey) => void;
}

const MAX_LOCAL_LOGO_BYTES = 300 * 1024; // 300 KB jika disimpan langsung di dokumen Firestore

export function PengaturanGlobalPage({
  settings,
  onSaveSettings,
  onResetDefault,
  onNavigate,
}: PengaturanGlobalPageProps) {
  const { confirm, alert } = useDialog();
  const [draft, setDraft] = useState<GlobalSettings>(settings);
  const [logoError, setLogoError] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [fbPickerOpen, setFbPickerOpen] = useState(false);
  const [copiedPreview, setCopiedPreview] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const update = <K extends keyof GlobalSettings>(key: K, value: GlobalSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const samplePreviewMessage = useMemo(() => {
    return generateSampleWhatsAppMessage(draft.whatsappMessageFormat, draft);
  }, [draft]);

  const handleInsertTag = (tag: string) => {
    const textarea = textareaRef.current;
    const current = draft.whatsappMessageFormat || '';
    if (!textarea) {
      update('whatsappMessageFormat', current + tag);
      return;
    }
    const start = textarea.selectionStart ?? current.length;
    const end = textarea.selectionEnd ?? current.length;
    const nextValue = current.slice(0, start) + tag + current.slice(end);
    update('whatsappMessageFormat', nextValue);
    window.setTimeout(() => {
      textarea.focus();
      const nextCursor = start + tag.length;
      textarea.setSelectionRange(nextCursor, nextCursor);
    }, 10);
  };

  const handleResetFormat = async () => {
    const ok = await confirm({
      title: 'Kembalikan Format Pesan Bawaan?',
      message: 'Format pesan WhatsApp akan dikembalikan ke susunan bawaan sistem SajiPOS.',
      confirmLabel: 'Ya, Kembalikan',
      tone: 'primary',
    });
    if (ok) {
      update('whatsappMessageFormat', DEFAULT_WHATSAPP_MESSAGE_FORMAT);
    }
  };

  const handleCopyPreview = async () => {
    try {
      await navigator.clipboard.writeText(samplePreviewMessage);
      setCopiedPreview(true);
      window.setTimeout(() => setCopiedPreview(false), 2000);
    } catch {
      // Abaikan bila clipboard diblokir
    }
  };

  const handleTestWhatsApp = () => {
    const waUrl = `https://wa.me/?text=${encodeURIComponent(samplePreviewMessage)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const check = validateImageFile(file, draft);
    if (!check.valid) {
      setLogoError(check.error);
      return;
    }

    setLogoError('');
    if (draft.storageProvider === 'lokal') {
      try {
        const dataUrl = await readFileAsLocalDataUrl(file, MAX_LOCAL_LOGO_BYTES);
        update('logoUrl', dataUrl);
      } catch (err) {
        setLogoError(
          err instanceof Error ? err.message : 'Gagal membaca file gambar. Silakan coba lagi.',
        );
      }
      return;
    }

    setUploadingLogo(true);
    try {
      const uploaded = await uploadImageToFileBrowser(file, 'logo', draft);
      update('logoUrl', uploaded.url);
    } catch (err) {
      setLogoError(
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah logo ke FileBrowser.',
      );
    } finally {
      setUploadingLogo(false);
    }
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
      whatsappMessageFormat: draft.whatsappMessageFormat?.trim() || DEFAULT_WHATSAPP_MESSAGE_FORMAT,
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
        <div className="flex flex-col sm:flex-row sm:items-start gap-4 pb-4 border-b border-[#F2F4F7]">
          <div className="w-20 h-20 rounded-xl border border-[#E4E7EC] bg-[#F8F9FA] flex items-center justify-center overflow-hidden shrink-0">
            {draft.logoUrl ? (
              <img
                src={draft.logoUrl}
                alt={`Logo ${draft.businessName || 'usaha'}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain p-1.5"
              />
            ) : (
              <ImageIcon className="w-6 h-6 text-[#9CA3AF]" strokeWidth={1.6} />
            )}
          </div>
          <div className="space-y-2.5 flex-1 min-w-0">
            <div>
              <p className="text-[13.5px] font-medium text-[#111827]">Logo Usaha</p>
              <p className="text-[12.5px] text-[#6B7280]">
                {draft.storageProvider === 'lokal'
                  ? 'Mode Lokal: PNG, JPG, WebP, atau SVG · Maksimal 300 KB.'
                  : `Terhubung ke FileBrowser (${draft.storageBaseUrl || 'https://browser.septianari.my.id'}) · Maksimal ${draft.storageMaxFileSizeMb || 5} MB.`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={(e) => void handleLogoFileChange(e)}
                className="sr-only"
                aria-label="Upload logo usaha"
              />
              <button
                type="button"
                disabled={uploadingLogo}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] disabled:opacity-60 text-[13px] font-medium text-[#111827] transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingLogo
                    ? 'Mengunggah...'
                    : draft.storageProvider === 'lokal'
                    ? draft.logoUrl
                      ? 'Ganti Logo'
                      : 'Upload Logo'
                    : 'Upload ke FileBrowser'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setFbPickerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] transition-colors cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Pilih dari FileBrowser</span>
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

      {/* Format Pesan WhatsApp */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-5">
        <div className="border-b border-[#E4E7EC] pb-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EBF7EE] text-[#15803D] flex items-center justify-center shrink-0">
              <MessageSquare className="w-[18px] h-[18px]" strokeWidth={1.8} />
            </div>
            <div>
              <h2 className="font-display text-[16px] font-semibold text-[#111827]">
                Format Pesan WhatsApp
              </h2>
              <p className="text-[13px] text-[#6B7280] mt-0.5">
                Kustomisasi susunan pesan otomatis saat membagikan nota, invoice, atau struk pesanan ke nomor WhatsApp pelanggan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetFormat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[12.5px] font-medium text-[#374151] transition-colors shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Format Bawaan</span>
          </button>
        </div>

        {/* Variabel yang Tersedia */}
        <div className="space-y-2">
          <label className="block text-[13px] font-medium text-[#374151]">
            Klik tag variabel untuk menyisipkan ke dalam pesan:
          </label>
          <div className="flex flex-wrap gap-1.5">
            {WHATSAPP_VARIABLE_TAGS.map((item) => (
              <button
                key={item.tag}
                type="button"
                onClick={() => handleInsertTag(item.tag)}
                title={`${item.desc} (Contoh: ${item.example})`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D0D5DD] bg-[#F8F9FA] hover:bg-[#EBF3EE] hover:border-[#0F5132] text-[12px] font-mono text-[#111827] transition-colors cursor-pointer select-none"
              >
                <span className="text-[#0F5132] font-bold">+</span>
                <span>{item.tag}</span>
              </button>
            ))}
          </div>
          <p className="text-[12px] text-[#6B7280]">
            Format gaya teks WhatsApp: <code className="text-[#0F5132] font-mono">*tebal*</code>, <code className="text-[#0F5132] font-mono">_miring_</code>, dan <code className="text-[#0F5132] font-mono">~coret~</code>.
          </p>
        </div>

        {/* Editor & Live Preview Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-1">
          {/* Kolom Editor */}
          <div className="lg:col-span-7 space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="sg-wa-format" className="block text-[13px] font-medium text-[#374151]">
                Template Teks Pesan
              </label>
              <span className="text-[12px] font-mono tabular-nums text-[#6B7280]">
                {(draft.whatsappMessageFormat || '').length} / 2000 karakter
              </span>
            </div>
            <textarea
              ref={textareaRef}
              id="sg-wa-format"
              rows={13}
              value={draft.whatsappMessageFormat}
              onChange={(e) => update('whatsappMessageFormat', e.target.value)}
              placeholder="Tuliskan format pesan WhatsApp di sini..."
              className="w-full p-3.5 rounded-lg border border-[#D0D5DD] font-mono text-[13px] leading-relaxed text-[#111827] focus:border-[#0F5132] focus:outline-none focus:ring-1 focus:ring-[#0F5132]"
            />
          </div>

          {/* Kolom Pratinjau WhatsApp */}
          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#374151]">
                Pratinjau Tampilan Chat
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyPreview}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0F5132] hover:underline cursor-pointer"
                >
                  {copiedPreview ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin</span>
                    </>
                  )}
                </button>
                <span className="text-[#D0D5DD]">·</span>
                <button
                  type="button"
                  onClick={handleTestWhatsApp}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#15803D] hover:underline cursor-pointer"
                  title="Buka WhatsApp Web dengan format ini"
                >
                  <span>Tes Kirim</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Smartphone Chat Bubble Mockup */}
            <div className="border border-[#D0D5DD] rounded-xl overflow-hidden shadow-sm bg-[#ECE5DD]">
              {/* WhatsApp Mockup Header */}
              <div className="px-3.5 py-2.5 bg-[#075E54] text-white flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center text-[12px] font-bold shrink-0">
                    {draft.businessName.charAt(0) || 'S'}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold leading-tight truncate">
                      {draft.businessName || 'SajiPOS'}
                    </p>
                    <p className="text-[10.5px] text-[#A7F3D0] leading-tight">Online</p>
                  </div>
                </div>
                <span className="text-[11px] text-white/80">WhatsApp</span>
              </div>

              {/* Chat Bubble Container */}
              <div className="p-3.5 max-h-[360px] overflow-y-auto">
                <div className="bg-[#E7F8E8] text-[#111827] border border-[#CDE5CF] rounded-lg p-3 shadow-xs relative text-[12.5px] leading-relaxed break-words whitespace-pre-wrap font-sans">
                  {samplePreviewMessage}
                  <div className="mt-1 flex items-center justify-end gap-1 text-[10.5px] text-[#6B7280]">
                    <span>12:30</span>
                    <span className="text-[#34B7F1] font-bold">✓✓</span>
                  </div>
                </div>
              </div>
            </div>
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

      <FileBrowserPickerModal
        open={fbPickerOpen}
        folder="logo"
        baseFolder={draft.storageBucketName || 'sajipos'}
        title="Pilih Logo dari FileBrowser"
        onClose={() => setFbPickerOpen(false)}
        onSelect={(url) => {
          setLogoError('');
          update('logoUrl', url);
        }}
      />
    </form>
  );
}
