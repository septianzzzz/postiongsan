import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Database,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  checkFileBrowserStatus,
  type FileBrowserStatus,
} from '../utils/filebrowserStorage';
import { hashPassword } from '../utils/auth';
import { isPosTransaction } from '../utils/orderFilters';
import type { DeleteDataKey } from '../lib/firestoreRepo';
import type {
  AllowedImageFormat,
  BackupInterval,
  CalendarEventRecord,
  Category,
  Customer,
  DatabaseMode,
  EquipmentNeed,
  EventRecord,
  GlobalSettings,
  IngredientRecord,
  MenuItem,
  Order,
  PackageRecord,
  RoleDefinition,
  StorageProvider,
  TableRecord,
  UserAccount,
} from '../types';

export interface AppDataSnapshot {
  settings: GlobalSettings;
  categories: Category[];
  menuItems: MenuItem[];
  packages: PackageRecord[];
  tables: TableRecord[];
  events: EventRecord[];
  orders: Order[];
  customers: Customer[];
  roles: RoleDefinition[];
  users: UserAccount[];
  ingredients?: IngredientRecord[];
  calendarEvents?: CalendarEventRecord[];
  equipmentNeeds?: EquipmentNeed[];
}

interface PengaturanDatabasePageProps {
  settings: GlobalSettings;
  dataSnapshot: AppDataSnapshot;
  isCloudConnected?: boolean;
  cloudUserEmail?: string | null;
  onConnectGoogle?: () => void;
  onDisconnectGoogle?: () => void;
  onSaveSettings: (next: GlobalSettings) => void;
  onImportData: (payload: Partial<AppDataSnapshot>) => void;
  onDeleteSelectedData?: (keys: DeleteDataKey[], authorizedByName: string) => Promise<{ totalDeleted: number }>;
  onResetDefault: () => void;
}

const DELETE_DATA_OPTIONS: Array<{
  key: DeleteDataKey;
  label: string;
  hint: string;
}> = [
  { key: 'rekap-harian', label: 'Rekap Harian', hint: 'Seluruh transaksi pesanan' },
  { key: 'rekap-event', label: 'Rekap Event', hint: 'Data event & pesanan event' },
  { key: 'rekap-pesanan', label: 'Rekap Pesanan', hint: 'Transaksi input pesanan' },
  { key: 'rekap-menu', label: 'Rekap Menu Makanan', hint: 'Pesanan berisi menu makanan' },
  { key: 'rekap-paket', label: 'Rekap Paket', hint: 'Pesanan berisi paket' },
  { key: 'paket', label: 'Paket', hint: 'Master daftar paket' },
  { key: 'menu-makanan', label: 'Menu Makanan', hint: 'Master daftar menu' },
  { key: 'pelanggan', label: 'Pelanggan', hint: 'Data pelanggan' },
  { key: 'lain-bahan', label: 'Bahan', hint: 'Data stok bahan baku' },
  { key: 'lain-perlengkapan', label: 'List Kebutuhan Perlengkapan', hint: 'Daftar perlengkapan' },
];

const IMAGE_FORMATS: AllowedImageFormat[] = ['PNG', 'JPG', 'WEBP', 'SVG'];
const DATABASE_PROVIDERS = [
  'PostgreSQL',
  'MySQL',
  'MariaDB',
  'Cloud Firestore',
  'Lainnya',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function PengaturanDatabasePage({
  settings,
  dataSnapshot,
  isCloudConnected = false,
  cloudUserEmail,
  onConnectGoogle,
  onDisconnectGoogle,
  onSaveSettings,
  onImportData,
  onDeleteSelectedData,
  onResetDefault,
}: PengaturanDatabasePageProps) {
  const [draft, setDraft] = useState<GlobalSettings>(settings);
  const [importError, setImportError] = useState('');
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    payload: Partial<AppDataSnapshot>;
    summary: Array<{ label: string; count: number }>;
  } | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [selectiveDeleteOpen, setSelectiveDeleteOpen] = useState(false);
  const [selectedDeleteKeys, setSelectedDeleteKeys] = useState<DeleteDataKey[]>([]);
  const [deleteUsername, setDeleteUsername] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [deletingSelected, setDeletingSelected] = useState(false);
  const [fbStatus, setFbStatus] = useState<FileBrowserStatus | null>(null);
  const [testingFb, setTestingFb] = useState(false);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const deleteCounts = useMemo<Record<DeleteDataKey, number>>(() => {
    const orders = dataSnapshot.orders || [];
    return {
      'rekap-harian': orders.length,
      'rekap-event':
        (dataSnapshot.events?.length || 0) + orders.filter((o) => Boolean(o.eventId)).length,
      'rekap-pesanan': orders.filter((o) => !isPosTransaction(o, settings)).length,
      'rekap-menu': orders.filter((o) =>
        o.items.some((it) => it.itemType !== 'paket' && !it.packageId),
      ).length,
      'rekap-paket': orders.filter((o) =>
        o.items.some((it) => it.itemType === 'paket' || Boolean(it.packageId)),
      ).length,
      paket: dataSnapshot.packages?.length || 0,
      'menu-makanan': dataSnapshot.menuItems?.length || 0,
      pelanggan: dataSnapshot.customers?.length || 0,
      'lain-bahan': dataSnapshot.ingredients?.length || 0,
      'lain-perlengkapan': dataSnapshot.equipmentNeeds?.length || 0,
    };
  }, [dataSnapshot, settings]);

  const openSelectiveDeleteModal = () => {
    setSelectedDeleteKeys([]);
    setDeleteUsername('');
    setDeletePassword('');
    setShowDeletePassword(false);
    setDeleteError('');
    setSelectiveDeleteOpen(true);
  };

  const closeSelectiveDeleteModal = () => {
    if (deletingSelected) return;
    setSelectiveDeleteOpen(false);
    setDeletePassword('');
    setDeleteError('');
  };

  const toggleDeleteKey = (key: DeleteDataKey) => {
    setDeleteError('');
    setSelectedDeleteKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const toggleAllDeleteKeys = () => {
    setDeleteError('');
    if (selectedDeleteKeys.length === DELETE_DATA_OPTIONS.length) {
      setSelectedDeleteKeys([]);
    } else {
      setSelectedDeleteKeys(DELETE_DATA_OPTIONS.map((opt) => opt.key));
    }
  };

  const handleConfirmSelectiveDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onDeleteSelectedData) {
      setDeleteError('Fitur hapus data belum terhubung.');
      return;
    }
    if (selectedDeleteKeys.length === 0) {
      setDeleteError('Pilih minimal satu data yang akan dihapus.');
      return;
    }
    const cleanUsername = deleteUsername.trim().toLowerCase();
    if (!cleanUsername || !deletePassword) {
      setDeleteError('Mohon masukkan username dan password akun yang berwenang.');
      return;
    }

    setDeletingSelected(true);
    setDeleteError('');
    try {
      const targetUser = dataSnapshot.users.find(
        (u) => (u.username || u.email || '').trim().toLowerCase() === cleanUsername,
      );
      if (!targetUser) {
        setDeleteError('Username tidak ditemukan pada data user.');
        return;
      }
      if (!targetUser.active) {
        setDeleteError('Akun user tersebut sedang nonaktif.');
        return;
      }
      if (!targetUser.passwordHash) {
        setDeleteError('Akun ini belum memiliki password. Atur password di menu Pengaturan > User.');
        return;
      }
      const inputHash = await hashPassword(deletePassword);
      if (inputHash !== targetUser.passwordHash) {
        setDeleteError('Password tidak sesuai.');
        return;
      }

      if (dataSnapshot.roles.length === 0) {
        setDeleteError('Belum ada role yang dikonfigurasi pada Modul Role User.');
        return;
      }
      const targetRole = dataSnapshot.roles.find((r) => r.id === targetUser.roleId);
      if (!targetRole) {
        setDeleteError('Role untuk akun tersebut tidak ditemukan di Modul Role User.');
        return;
      }
      if (!targetRole.permissions['pengaturan-database']?.delete) {
        setDeleteError(
          `Level user "${targetRole.name}" tidak diizinkan menghapus data pada modul Database & Storage di Modul Role User.`,
        );
        return;
      }

      const deniedLabels = DELETE_DATA_OPTIONS.filter((opt) => {
        if (!selectedDeleteKeys.includes(opt.key)) return false;
        const modPerm = targetRole.permissions[opt.key];
        return modPerm !== undefined && !modPerm.delete;
      }).map((opt) => opt.label);

      if (deniedLabels.length > 0) {
        setDeleteError(
          `Level user "${targetRole.name}" tidak memiliki izin Hapus untuk: ${deniedLabels.join(', ')}.`,
        );
        return;
      }

      await onDeleteSelectedData(selectedDeleteKeys, targetUser.name || targetUser.username);
      setSelectiveDeleteOpen(false);
      setSelectedDeleteKeys([]);
      setDeleteUsername('');
      setDeletePassword('');
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Gagal menghapus data terpilih. Silakan coba lagi.',
      );
    } finally {
      setDeletingSelected(false);
    }
  };

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleTestFileBrowser = async () => {
    setTestingFb(true);
    try {
      const result = await checkFileBrowserStatus(draft.storageBucketName || 'sajipos');
      setFbStatus(result);
    } catch (err) {
      setFbStatus({
        configured: false,
        connected: false,
        url: draft.storageBaseUrl || 'https://browser.septianari.my.id',
        baseFolder: `/${(draft.storageBucketName || 'sajipos').replace(/^\/+/, '')}`,
        message: err instanceof Error ? err.message : 'Gagal memeriksa koneksi FileBrowser.',
      });
    } finally {
      setTestingFb(false);
    }
  };

  const update = <K extends keyof GlobalSettings>(key: K, value: GlobalSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const toggleFormat = (format: AllowedImageFormat) => {
    setDraft((prev) => {
      const exists = prev.storageAllowedFormats.includes(format);
      if (exists && prev.storageAllowedFormats.length <= 1) return prev;
      return {
        ...prev,
        storageAllowedFormats: exists
          ? prev.storageAllowedFormats.filter((f) => f !== format)
          : [...prev.storageAllowedFormats, format],
      };
    });
  };

  const storageStats = useMemo(() => {
    const serialized = JSON.stringify(dataSnapshot);
    const totalBytes = new Blob([serialized]).size;
    const mediaBytes = new Blob([
      JSON.stringify({
        logoUrl: dataSnapshot.settings.logoUrl || '',
        menuImages: dataSnapshot.menuItems.map((m) => m.imageUrl || ''),
      }),
    ]).size;

    const uploadedMenuImages = dataSnapshot.menuItems.filter((m) => Boolean(m.imageUrl)).length;

    return {
      totalBytes,
      mediaBytes,
      uploadedMenuImages,
      hasLogo: Boolean(dataSnapshot.settings.logoUrl),
      rows: [
        { label: 'Pesanan', count: dataSnapshot.orders.length },
        { label: 'Menu Makanan', count: dataSnapshot.menuItems.length },
        { label: 'Paket', count: dataSnapshot.packages?.length || 0 },
        { label: 'Nomor Meja', count: dataSnapshot.tables?.length || 0 },
        { label: 'Kategori Menu', count: dataSnapshot.categories.length },
        { label: 'Pelanggan', count: dataSnapshot.customers.length },
        { label: 'Event', count: dataSnapshot.events.length },
        { label: 'Bahan', count: dataSnapshot.ingredients?.length || 0 },
        { label: 'Jadwal Kalender', count: dataSnapshot.calendarEvents?.length || 0 },
        { label: 'Kebutuhan Perlengkapan', count: dataSnapshot.equipmentNeeds?.length || 0 },
        { label: 'User', count: dataSnapshot.users.length },
        { label: 'Role User', count: dataSnapshot.roles.length },
      ],
    };
  }, [dataSnapshot]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...draft,
      databaseHost: draft.databaseHost.trim(),
      databaseName: draft.databaseName.trim(),
      storageBucketName: draft.storageBucketName.trim(),
      storageBaseUrl: draft.storageBaseUrl.trim(),
      storageMaxFileSizeMb: Math.max(1, Math.min(20, Number(draft.storageMaxFileSizeMb) || 2)),
    });
  };

  const handleExportJson = () => {
    const backup = {
      app: 'SajiPOS',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: dataSnapshot,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sajipos-backup-${getTodayDateString()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
      setImportError('File backup harus berformat .json.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const source =
          parsed && typeof parsed === 'object' && 'data' in parsed && typeof parsed.data === 'object'
            ? (parsed.data as Record<string, unknown>)
            : (parsed as Record<string, unknown>);

        if (!source || typeof source !== 'object' || Array.isArray(source)) {
          setImportError('Struktur file backup JSON tidak valid.');
          return;
        }

        const payload: Partial<AppDataSnapshot> = {};
        const summary: Array<{ label: string; count: number }> = [];

        if (source.settings && typeof source.settings === 'object' && !Array.isArray(source.settings)) {
          payload.settings = source.settings as GlobalSettings;
          summary.push({ label: 'Pengaturan', count: 1 });
        }

        const arrayKeys: Array<{ key: Exclude<keyof AppDataSnapshot, 'settings'>; label: string }> = [
          { key: 'categories', label: 'Kategori Menu' },
          { key: 'menuItems', label: 'Menu Makanan' },
          { key: 'packages', label: 'Paket' },
          { key: 'tables', label: 'Nomor Meja' },
          { key: 'events', label: 'Event' },
          { key: 'orders', label: 'Pesanan' },
          { key: 'customers', label: 'Pelanggan' },
          { key: 'ingredients', label: 'Bahan' },
          { key: 'calendarEvents', label: 'Jadwal Kalender' },
          { key: 'equipmentNeeds', label: 'Kebutuhan Perlengkapan' },
          { key: 'roles', label: 'Role User' },
          { key: 'users', label: 'User' },
        ];

        for (const item of arrayKeys) {
          const val = source[item.key];
          if (Array.isArray(val)) {
            (payload as Record<string, unknown>)[item.key] = val;
            summary.push({ label: item.label, count: val.length });
          }
        }

        if (summary.length === 0) {
          setImportError('File JSON tidak memuat bagian data SajiPOS yang dikenali.');
          return;
        }

        setImportError('');
        setPendingImport({
          fileName: file.name,
          payload,
          summary,
        });
      } catch {
        setImportError('File JSON tidak dapat dibaca. Pastikan format file benar.');
      }
    };
    reader.onerror = () => {
      setImportError('Gagal membaca file backup. Silakan coba lagi.');
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    onImportData(pendingImport.payload);
    setPendingImport(null);
  };

  const handleConfirmClear = () => {
    setConfirmClearOpen(false);
    onResetDefault();
  };

  return (
    <>
      <form onSubmit={handleSubmit} noValidate className="max-w-4xl space-y-6">
        {/* Konfigurasi Database */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="border-b border-[#E4E7EC] pb-3.5 flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EBF3EE] text-[#0F5132] flex items-center justify-center shrink-0">
              <Database className="w-[18px] h-[18px]" strokeWidth={1.8} />
            </div>
            <div>
              <h2 className="font-display text-[16px] font-semibold text-[#111827]">
                Konfigurasi Database
              </h2>
              <p className="text-[13px] text-[#6B7280] mt-0.5">
                Atur mode penyimpanan data aplikasi dan jadwal pencadangan.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                {
                  value: 'memori' as DatabaseMode,
                  title: 'Memori Sesi (Lokal)',
                  desc: 'Data disimpan sementara di sesi browser saat ini tanpa koneksi server.',
                },
                {
                  value: 'eksternal' as DatabaseMode,
                  title: 'Database Eksternal',
                  desc: 'Siapkan referensi jenis, host, dan nama database untuk integrasi backend.',
                },
              ]
            ).map((option) => {
              const selected = draft.databaseMode === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex items-start gap-3 p-4 rounded-lg border transition-colors cursor-pointer select-none ${
                    selected
                      ? 'border-[#C6DED0] bg-[#EBF3EE]/50'
                      : 'border-[#E4E7EC] bg-white hover:bg-[#F8F9FA]'
                  }`}
                >
                  <input
                    type="radio"
                    name="databaseMode"
                    value={option.value}
                    checked={selected}
                    onChange={() => update('databaseMode', option.value)}
                    className="mt-1 w-4 h-4 accent-[#0F5132]"
                  />
                  <span>
                    <span className="block text-[13.5px] font-semibold text-[#111827]">
                      {option.title}
                    </span>
                    <span className="block text-[12.5px] text-[#6B7280] mt-0.5 leading-relaxed">
                      {option.desc}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>

          {draft.databaseMode === 'eksternal' && (
            <div className="space-y-4 pt-1 border-t border-[#F2F4F7]">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3">
                <div>
                  <label
                    htmlFor="db-provider"
                    className="block text-[13px] font-medium text-[#374151] mb-1.5"
                  >
                    Jenis Database
                  </label>
                  <select
                    id="db-provider"
                    value={draft.databaseProvider}
                    onChange={(e) => update('databaseProvider', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
                  >
                    <option value="">Pilih jenis database</option>
                    {DATABASE_PROVIDERS.map((provider) => (
                      <option key={provider} value={provider}>
                        {provider}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="db-host"
                    className="block text-[13px] font-medium text-[#374151] mb-1.5"
                  >
                    {draft.databaseProvider === 'Cloud Firestore'
                      ? 'Project ID Firebase'
                      : 'Host / Endpoint'}
                  </label>
                  <input
                    id="db-host"
                    type="text"
                    placeholder={
                      draft.databaseProvider === 'Cloud Firestore'
                        ? 'contoh-project-id'
                        : 'db.domainanda.com'
                    }
                    value={draft.databaseHost}
                    onChange={(e) => update('databaseHost', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="db-name"
                    className="block text-[13px] font-medium text-[#374151] mb-1.5"
                  >
                    {draft.databaseProvider === 'Cloud Firestore'
                      ? 'Database ID Firestore'
                      : 'Nama Database'}
                  </label>
                  <input
                    id="db-name"
                    type="text"
                    placeholder={
                      draft.databaseProvider === 'Cloud Firestore' ? '(default)' : 'sajipos_db'
                    }
                    value={draft.databaseName}
                    onChange={(e) => update('databaseName', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>
              <p className="text-[12.5px] text-[#6B7280] leading-relaxed">
                {draft.databaseProvider === 'Cloud Firestore'
                  ? 'Proyek dan Database ID di atas terhubung langsung melalui konfigurasi Firebase aplikasi ini.'
                  : 'Kredensial rahasia (username, kata sandi, atau kunci akses) tidak disimpan di browser dan hanya dikonfigurasi di sisi server.'}
              </p>

              {draft.databaseProvider === 'Cloud Firestore' && (
                <div className="p-3.5 rounded-lg bg-[#F8F9FA] border border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[#111827]">
                      {isCloudConnected
                        ? `Sinkronisasi Cloud Firestore aktif${cloudUserEmail ? ` (${cloudUserEmail})` : ''}`
                        : 'Sinkronisasi Cloud Firestore belum aktif'}
                    </p>
                    <p className="text-[12px] text-[#6B7280] mt-0.5">
                      {isCloudConnected
                        ? 'Data pelanggan, user, menu, dan pesanan tersinkron otomatis ke database Firestore.'
                        : 'Masuk dengan akun staf atau akun Pemilik (Google) agar data langsung tersimpan di database Firestore.'}
                    </p>
                  </div>
                  {isCloudConnected ? (
                    onDisconnectGoogle && (
                      <button
                        type="button"
                        onClick={onDisconnectGoogle}
                        className="px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[12.5px] font-medium text-[#374151] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Putuskan Sesi
                      </button>
                    )
                  ) : (
                    onConnectGoogle && (
                      <button
                        type="button"
                        onClick={onConnectGoogle}
                        className="px-3.5 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[12.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Hubungkan Akun Google
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-[#F2F4F7] space-y-3">
            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draft.autoBackupEnabled}
                onChange={(e) => update('autoBackupEnabled', e.target.checked)}
                className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
              />
              <span>
                <span className="block text-[13.5px] font-medium text-[#111827]">
                  Aktifkan pengingat jadwal backup rutin
                </span>
                <span className="block text-[12.5px] text-[#6B7280]">
                  Menyimpan preferensi frekuensi pencadangan data operasional.
                </span>
              </span>
            </label>

            {draft.autoBackupEnabled && (
              <div className="pl-7 max-w-xs">
                <label
                  htmlFor="db-backup-interval"
                  className="block text-[13px] font-medium text-[#374151] mb-1.5"
                >
                  Interval Backup
                </label>
                <select
                  id="db-backup-interval"
                  value={draft.autoBackupInterval}
                  onChange={(e) => update('autoBackupInterval', e.target.value as BackupInterval)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
                >
                  <option value="harian">Harian</option>
                  <option value="mingguan">Mingguan</option>
                  <option value="bulanan">Bulanan</option>
                </select>
              </div>
            )}
          </div>
        </section>

        {/* Konfigurasi Storage */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="border-b border-[#E4E7EC] pb-3.5 flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EBF3EE] text-[#0F5132] flex items-center justify-center shrink-0">
              <HardDrive className="w-[18px] h-[18px]" strokeWidth={1.8} />
            </div>
            <div>
              <h2 className="font-display text-[16px] font-semibold text-[#111827]">
                Konfigurasi Storage
              </h2>
              <p className="text-[13px] text-[#6B7280] mt-0.5">
                Atur lokasi dan batas unggahan untuk logo usaha serta foto menu makanan.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                {
                  value: 'filebrowser' as StorageProvider,
                  title: 'FileBrowser (Eksternal)',
                  desc: 'Simpan logo dan foto menu ke server FileBrowser (browser.septianari.my.id).',
                },
                {
                  value: 'lokal' as StorageProvider,
                  title: 'Penyimpanan Lokal',
                  desc: 'File logo dan gambar dibaca langsung dari perangkat pengguna.',
                },
                {
                  value: 'object_storage' as StorageProvider,
                  title: 'Object Storage / Cloud',
                  desc: 'Siapkan nama bucket dan URL publik dasar untuk penyimpanan cloud.',
                },
              ]
            ).map((option) => {
              const selected = draft.storageProvider === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex items-start gap-3 p-4 rounded-lg border transition-colors cursor-pointer select-none ${
                    selected
                      ? 'border-[#C6DED0] bg-[#EBF3EE]/50'
                      : 'border-[#E4E7EC] bg-white hover:bg-[#F8F9FA]'
                  }`}
                >
                  <input
                    type="radio"
                    name="storageProvider"
                    value={option.value}
                    checked={selected}
                    onChange={() => {
                      update('storageProvider', option.value);
                      if (option.value === 'filebrowser') {
                        if (!draft.storageBaseUrl.trim()) {
                          update('storageBaseUrl', 'https://browser.septianari.my.id');
                        }
                        if (!draft.storageBucketName.trim()) {
                          update('storageBucketName', 'sajipos');
                        }
                      }
                    }}
                    className="mt-1 w-4 h-4 accent-[#0F5132]"
                  />
                  <span>
                    <span className="block text-[13.5px] font-semibold text-[#111827]">
                      {option.title}
                    </span>
                    <span className="block text-[12.5px] text-[#6B7280] mt-0.5 leading-relaxed">
                      {option.desc}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>

          {draft.storageProvider === 'filebrowser' && (
            <div className="space-y-4 pt-3 border-t border-[#F2F4F7]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="st-fb-url"
                    className="block text-[13px] font-medium text-[#374151] mb-1.5"
                  >
                    URL FileBrowser
                  </label>
                  <input
                    id="st-fb-url"
                    type="url"
                    placeholder="https://browser.septianari.my.id"
                    value={draft.storageBaseUrl || 'https://browser.septianari.my.id'}
                    onChange={(e) => update('storageBaseUrl', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono text-[13.5px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="st-fb-folder"
                    className="block text-[13px] font-medium text-[#374151] mb-1.5"
                  >
                    Folder Dasar di FileBrowser
                  </label>
                  <input
                    id="st-fb-folder"
                    type="text"
                    placeholder="sajipos"
                    value={draft.storageBucketName}
                    onChange={(e) => update('storageBucketName', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono text-[13.5px] focus:border-[#0F5132] focus:outline-none"
                  />
                  <p className="text-[11.5px] text-[#6B7280] mt-1">
                    Subfolder otomatis: <span className="font-mono">/logo</span>,{' '}
                    <span className="font-mono">/menu</span>, <span className="font-mono">/paket</span>
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-[#F8F9FA] border border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[13px] font-medium text-[#111827]">
                    {fbStatus
                      ? fbStatus.connected
                        ? 'Koneksi FileBrowser Aktif'
                        : 'Koneksi FileBrowser Belum Terhubung'
                      : 'Koneksi Server FileBrowser (browser.septianari.my.id)'}
                  </p>
                  <p className="text-[12px] text-[#6B7280] leading-relaxed">
                    {fbStatus
                      ? fbStatus.message
                      : 'Username dan password FileBrowser dikonfigurasi di Secrets server (FILEBROWSER_USERNAME & FILEBROWSER_PASSWORD).'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={testingFb}
                  onClick={() => void handleTestFileBrowser()}
                  className="px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] disabled:opacity-60 text-[12.5px] font-medium text-[#111827] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {testingFb ? 'Memeriksa...' : 'Uji Koneksi FileBrowser'}
                </button>
              </div>
            </div>
          )}

          {draft.storageProvider === 'object_storage' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#F2F4F7]">
              <div>
                <label
                  htmlFor="st-bucket"
                  className="block text-[13px] font-medium text-[#374151] mb-1.5"
                >
                  Nama Bucket / Folder Utama
                </label>
                <input
                  id="st-bucket"
                  type="text"
                  placeholder="aset-menu-usaha"
                  value={draft.storageBucketName}
                  onChange={(e) => update('storageBucketName', e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="st-base-url"
                  className="block text-[13px] font-medium text-[#374151] mb-1.5"
                >
                  URL Publik Dasar
                </label>
                <input
                  id="st-base-url"
                  type="url"
                  placeholder="https://cdn.domainanda.com"
                  value={draft.storageBaseUrl}
                  onChange={(e) => update('storageBaseUrl', e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3 border-t border-[#F2F4F7]">
            <div>
              <label
                htmlFor="st-max-size"
                className="block text-[13px] font-medium text-[#374151] mb-1.5"
              >
                Batas Ukuran File Maksimal (MB)
              </label>
              <input
                id="st-max-size"
                type="number"
                min={1}
                max={20}
                value={draft.storageMaxFileSizeMb}
                onChange={(e) => update('storageMaxFileSizeMb', Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-[13px] font-medium text-[#374151] mb-1.5">
                Format Gambar Diizinkan
              </span>
              <div className="flex flex-wrap gap-2">
                {IMAGE_FORMATS.map((fmt) => {
                  const checked = draft.storageAllowedFormats.includes(fmt);
                  const isLast = checked && draft.storageAllowedFormats.length <= 1;
                  return (
                    <label
                      key={fmt}
                      className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-[13px] font-medium transition-colors cursor-pointer select-none ${
                        checked
                          ? 'border-[#C6DED0] bg-[#EBF3EE]/60 text-[#0F5132]'
                          : 'border-[#E4E7EC] bg-white text-[#4B5563] hover:bg-[#F8F9FA]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isLast}
                        onChange={() => toggleFormat(fmt)}
                        className="w-3.5 h-3.5 rounded accent-[#0F5132]"
                      />
                      <span>{fmt}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <label className="flex items-start gap-3 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={draft.storageAutoCompress}
              onChange={(e) => update('storageAutoCompress', e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
            />
            <span>
              <span className="block text-[13.5px] font-medium text-[#111827]">
                Aktifkan kompresi gambar otomatis
              </span>
              <span className="block text-[12.5px] text-[#6B7280]">
                Menghemat ruang penyimpanan saat foto menu berukuran besar diunggah.
              </span>
            </span>
          </label>
        </section>

        {/* Ringkasan Kapasitas Data Saat Ini */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display text-[16px] font-semibold text-[#111827]">
                Ringkasan Penyimpanan Saat Ini
              </h2>
              <p className="text-[13px] text-[#6B7280] mt-0.5">
                Jumlah data dan perkiraan ukuran memori yang sedang aktif di sesi ini.
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-[12px] text-[#6B7280]">Total Ukuran Data</p>
              <p className="font-mono text-[17px] font-semibold text-[#0F5132] tabular-nums">
                {formatBytes(storageStats.totalBytes)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x divide-[#F2F4F7] border-b border-[#F2F4F7]">
            <div className="p-4">
              <p className="text-[12px] text-[#6B7280]">Mode Database</p>
              <p className="text-[13.5px] font-semibold text-[#111827] mt-1">
                {settings.databaseMode === 'eksternal' ? 'Database Eksternal' : 'Memori Sesi'}
              </p>
            </div>
            <div className="p-4">
              <p className="text-[12px] text-[#6B7280]">Penyimpanan File</p>
              <p className="text-[13.5px] font-semibold text-[#111827] mt-1">
                {settings.storageProvider === 'filebrowser'
                  ? 'FileBrowser'
                  : settings.storageProvider === 'object_storage'
                  ? 'Object Storage'
                  : 'Lokal Browser'}
              </p>
            </div>
            <div className="p-4">
              <p className="text-[12px] text-[#6B7280]">Aset Media Tersimpan</p>
              <p className="font-mono text-[13.5px] font-semibold text-[#111827] tabular-nums mt-1">
                {(storageStats.hasLogo ? 1 : 0) + storageStats.uploadedMenuImages} file
              </p>
            </div>
            <div className="p-4">
              <p className="text-[12px] text-[#6B7280]">Ukuran Media</p>
              <p className="font-mono text-[13.5px] font-semibold text-[#111827] tabular-nums mt-1">
                {formatBytes(storageStats.mediaBytes)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead>
                <tr className="bg-[#F8F9FA] text-[#4B5563] text-left border-b border-[#E4E7EC]">
                  <th className="px-5 py-2.5 font-medium">Entitas Data</th>
                  <th className="px-5 py-2.5 font-medium text-right">Jumlah Rekord</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F4F7]">
                {storageStats.rows.map((row) => (
                  <tr key={row.label}>
                    <td className="px-5 py-2.5 text-[#374151]">{row.label}</td>
                    <td className="px-5 py-2.5 text-right font-mono tabular-nums text-[#111827]">
                      {row.count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Backup, Restore & Pembersihan Data */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E4E7EC] pb-3.5">
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Backup &amp; Pemulihan Data
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-0.5">
              Ekspor seluruh data ke file JSON untuk cadangan lokal, pulihkan dari file backup, atau
              kosongkan data sesi.
            </p>
          </div>

          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFileChange}
            className="sr-only"
            aria-label="Import file backup JSON"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13.5px] font-medium text-[#111827] transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export Data (JSON)</span>
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13.5px] font-medium text-[#111827] transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Import Data (JSON)</span>
            </button>
            <button
              type="button"
              onClick={openSelectiveDeleteModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#FECDD3] bg-white hover:bg-[#FFF1F2] text-[13.5px] font-medium text-[#BE123C] transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Hapus Data</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#BE123C] hover:bg-[#9F1239] text-white text-[13.5px] font-medium transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Kosongkan Semua Data</span>
            </button>
          </div>

          {importError && (
            <p role="alert" className="text-[13px] font-medium text-[#BE123C]">
              {importError}
            </p>
          )}
        </section>

        {/* Submit */}
        <div className="flex justify-end pt-1">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
          >
            Simpan Pengaturan Database &amp; Storage
          </button>
        </div>
      </form>

      {/* Modal Konfirmasi Import Data */}
      {pendingImport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-confirm-title"
        >
          <div className="bg-white border border-[#E4E7EC] rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
              <h3
                id="import-confirm-title"
                className="font-display text-[16px] font-semibold text-[#111827]"
              >
                Konfirmasi Import Data
              </h3>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                aria-label="Tutup dialog"
                className="p-1 rounded-md text-[#6B7280] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-[13.5px] text-[#374151] leading-relaxed">
                Data dari file <strong className="text-[#111827]">{pendingImport.fileName}</strong>{' '}
                akan menggantikan data yang sedang aktif untuk bagian berikut:
              </p>
              <div className="border border-[#E4E7EC] rounded-lg divide-y divide-[#F2F4F7] text-[13px]">
                {pendingImport.summary.map((row) => (
                  <div key={row.label} className="px-3.5 py-2 flex items-center justify-between">
                    <span className="text-[#374151]">{row.label}</span>
                    <span className="font-mono tabular-nums font-medium text-[#111827]">
                      {row.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className="px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-semibold cursor-pointer"
              >
                Terapkan Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Kosongkan Semua Data */}
      {confirmClearOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-confirm-title"
        >
          <div className="bg-white border border-[#E4E7EC] rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
              <h3
                id="clear-confirm-title"
                className="font-display text-[16px] font-semibold text-[#111827]"
              >
                Kosongkan Semua Data?
              </h3>
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                aria-label="Tutup dialog"
                className="p-1 rounded-md text-[#6B7280] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5">
              <p className="text-[13.5px] text-[#374151] leading-relaxed">
                Tindakan ini akan menghapus seluruh data pesanan, menu makanan, kategori, pelanggan,
                event, user, dan role pada sesi ini serta mengembalikan pengaturan ke awal.
              </p>
            </div>
            <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmClear}
                className="px-4 py-2 rounded-lg bg-[#BE123C] hover:bg-[#9F1239] text-white text-[13px] font-semibold cursor-pointer"
              >
                Ya, Kosongkan
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Hapus Data Terpilih dengan Verifikasi Akun */}
      {selectiveDeleteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="selective-delete-title"
          onClick={closeSelectiveDeleteModal}
        >
          <form
            onSubmit={(e) => void handleConfirmSelectiveDelete(e)}
            noValidate
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#E4E7EC] rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-lg"
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3 shrink-0">
              <h3
                id="selective-delete-title"
                className="font-display text-[16px] font-semibold text-[#111827]"
              >
                Hapus Data
              </h3>
              <button
                type="button"
                onClick={closeSelectiveDeleteModal}
                disabled={deletingSelected}
                aria-label="Tutup dialog"
                className="p-1 rounded-md text-[#6B7280] hover:bg-[#F2F4F7] disabled:opacity-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <p className="text-[13px] text-[#4B5563] leading-relaxed">
                Centang data yang ingin dihapus secara permanen dari database. Data yang sudah
                dihapus tidak dapat dikembalikan kecuali dari file backup JSON.
              </p>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-[#111827]">
                    Pilih Data ({selectedDeleteKeys.length}/{DELETE_DATA_OPTIONS.length})
                  </p>
                  <button
                    type="button"
                    onClick={toggleAllDeleteKeys}
                    className="text-[12.5px] font-medium text-[#0F5132] hover:underline cursor-pointer"
                  >
                    {selectedDeleteKeys.length === DELETE_DATA_OPTIONS.length
                      ? 'Batal Pilih Semua'
                      : 'Pilih Semua'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DELETE_DATA_OPTIONS.map((opt) => {
                    const checked = selectedDeleteKeys.includes(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className={`flex items-start gap-2.5 p-3 rounded-lg border transition-colors cursor-pointer select-none ${
                          checked
                            ? 'border-[#FECDD3] bg-[#FFF1F2]/70'
                            : 'border-[#E4E7EC] bg-white hover:bg-[#F8F9FA]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDeleteKey(opt.key)}
                          className="mt-0.5 w-4 h-4 rounded border-[#D0D5DD] accent-[#BE123C] shrink-0"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-medium text-[#111827] leading-snug">
                              {opt.label}
                            </span>
                            <span className="text-[11.5px] font-mono tabular-nums text-[#6B7280] shrink-0">
                              {deleteCounts[opt.key]}
                            </span>
                          </span>
                          <span className="block text-[11.5px] text-[#6B7280] mt-0.5">
                            {opt.hint}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-[#E4E7EC] space-y-3">
                <div>
                  <p className="text-[13px] font-semibold text-[#111827]">
                    Verifikasi Akun yang Berwenang
                  </p>
                  <p className="text-[12px] text-[#6B7280] mt-0.5">
                    Masukkan username dan password akun dengan izin <strong>Hapus</strong> di{' '}
                    <strong>Modul Role User</strong> (Database &amp; Storage serta data yang dipilih).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="del-auth-username"
                      className="block text-[12.5px] font-medium text-[#374151] mb-1"
                    >
                      Username <span className="text-[#BE123C]">*</span>
                    </label>
                    <input
                      id="del-auth-username"
                      type="text"
                      autoComplete="off"
                      value={deleteUsername}
                      onChange={(e) => {
                        setDeleteUsername(e.target.value);
                        if (deleteError) setDeleteError('');
                      }}
                      placeholder="Masukkan username"
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="del-auth-password"
                      className="block text-[12.5px] font-medium text-[#374151] mb-1"
                    >
                      Password <span className="text-[#BE123C]">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="del-auth-password"
                        type={showDeletePassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={deletePassword}
                        onChange={(e) => {
                          setDeletePassword(e.target.value);
                          if (deleteError) setDeleteError('');
                        }}
                        placeholder="Masukkan password"
                        className="w-full h-10 pl-3 pr-10 rounded-lg border border-[#D0D5DD] bg-white text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowDeletePassword((v) => !v)}
                        aria-label={showDeletePassword ? 'Sembunyikan password' : 'Lihat password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#111827] cursor-pointer"
                      >
                        {showDeletePassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {deleteError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[12.5px] font-medium text-[#BE123C]"
                >
                  {deleteError}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={closeSelectiveDeleteModal}
                disabled={deletingSelected}
                className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] disabled:opacity-50 text-[13px] font-medium text-[#374151] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={deletingSelected}
                className="px-4 py-2 rounded-lg bg-[#BE123C] hover:bg-[#9F1239] disabled:opacity-60 text-white text-[13px] font-semibold cursor-pointer"
              >
                {deletingSelected ? 'Menghapus...' : 'Hapus Data Terpilih'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
