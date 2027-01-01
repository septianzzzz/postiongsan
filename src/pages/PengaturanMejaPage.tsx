import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { GlobalSettings, Order, TableRecord, TableStatus } from '../types';
import { INITIAL_SETTINGS } from '../data/mockData';
import {
  getTableOccupancy,
  normalizeTableNumber,
  sortTablesNaturally,
} from '../utils/tableStatus';

interface PengaturanMejaPageProps {
  tables: TableRecord[];
  orders: Order[];
  settings: GlobalSettings;
  onSaveSettings: (next: GlobalSettings) => void;
  onSaveTable: (table: TableRecord, isNew: boolean) => void;
  onBulkCreateTables: (newTables: TableRecord[]) => void;
  onUpdateTableStatus: (
    tableId: string,
    status: TableStatus,
    extra?: { reservedBy?: string; reservedNote?: string; activeOrderId?: string },
  ) => void;
  onToggleActive: (tableId: string) => void;
  onDeleteTable: (tableId: string) => void;
}

const STATUS_LABEL: Record<TableStatus, string> = {
  tersedia: 'Tersedia',
  dipesan: 'Dipesan',
  reservasi: 'Reservasi',
};

const STATUS_BADGE: Record<TableStatus, string> = {
  tersedia: 'bg-[#EBF3EE] text-[#0F5132] border-[#C6DED0]',
  dipesan: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  reservasi: 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]',
};

function formatNumberWithPadding(prefix: string, num: number, padTwoDigits: boolean): string {
  const numText = padTwoDigits ? String(num).padStart(2, '0') : String(num);
  return `${prefix}${numText}`.trim();
}

export function PengaturanMejaPage({
  tables,
  orders,
  settings,
  onSaveSettings,
  onSaveTable,
  onBulkCreateTables,
  onUpdateTableStatus,
  onToggleActive,
  onDeleteTable,
}: PengaturanMejaPageProps) {
  const [activeTab, setActiveTab] = useState<'meja' | 'area'>('meja');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TableStatus>('all');

  // Area / Lokasi management state
  const tableAreas = useMemo(
    () => (Array.isArray(settings.tableAreas) ? settings.tableAreas : INITIAL_SETTINGS.tableAreas),
    [settings.tableAreas],
  );
  const [newAreaName, setNewAreaName] = useState('');
  const [areaError, setAreaError] = useState('');
  const [editingAreaOriginal, setEditingAreaOriginal] = useState<string | null>(null);
  const [editingAreaValue, setEditingAreaValue] = useState('');

  const tableCountByArea = useMemo(() => {
    const counts: Record<string, number> = {};
    tables.forEach((t) => {
      const key = (t.area || '').trim();
      if (key) counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [tables]);

  const handleAddArea = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newAreaName.trim().slice(0, 80);
    if (!cleaned) {
      setAreaError('Nama area / lokasi wajib diisi.');
      return;
    }
    if (tableAreas.length >= 50) {
      setAreaError('Maksimal 50 area / lokasi yang dapat disimpan.');
      return;
    }
    if (tableAreas.some((a) => a.toLowerCase() === cleaned.toLowerCase())) {
      setAreaError(`Area "${cleaned}" sudah terdaftar.`);
      return;
    }
    setAreaError('');
    onSaveSettings({
      ...settings,
      tableAreas: [...tableAreas, cleaned],
    });
    setNewAreaName('');
  };

  const handleStartEditArea = (areaName: string) => {
    setAreaError('');
    setEditingAreaOriginal(areaName);
    setEditingAreaValue(areaName);
  };

  const handleCancelEditArea = () => {
    setEditingAreaOriginal(null);
    setEditingAreaValue('');
    setAreaError('');
  };

  const handleSaveEditArea = (original: string) => {
    const cleaned = editingAreaValue.trim().slice(0, 80);
    if (!cleaned) {
      setAreaError('Nama area / lokasi tidak boleh kosong.');
      return;
    }
    if (
      cleaned.toLowerCase() !== original.toLowerCase() &&
      tableAreas.some((a) => a.toLowerCase() === cleaned.toLowerCase())
    ) {
      setAreaError(`Area "${cleaned}" sudah terdaftar.`);
      return;
    }
    setAreaError('');
    const nextAreas = tableAreas.map((a) => (a === original ? cleaned : a));
    onSaveSettings({
      ...settings,
      tableAreas: nextAreas,
    });
    setEditingAreaOriginal(null);
    setEditingAreaValue('');
  };

  const handleDeleteArea = (areaName: string) => {
    setAreaError('');
    const nextAreas = tableAreas.filter((a) => a !== areaName);
    onSaveSettings({
      ...settings,
      tableAreas: nextAreas,
    });
    if (editingAreaOriginal === areaName) {
      setEditingAreaOriginal(null);
      setEditingAreaValue('');
    }
  };

  // Modal Tambah / Ubah Meja
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<TableRecord | null>(null);
  const [formNumber, setFormNumber] = useState('');
  const [formArea, setFormArea] = useState('');
  const [formCapacity, setFormCapacity] = useState('4');
  const [formStatus, setFormStatus] = useState<TableStatus>('tersedia');
  const [formReservedBy, setFormReservedBy] = useState('');
  const [formReservedNote, setFormReservedNote] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState('');

  // Modal Buat Meja Otomatis
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkPrefix, setBulkPrefix] = useState('Meja ');
  const [bulkStart, setBulkStart] = useState('1');
  const [bulkEnd, setBulkEnd] = useState('10');
  const [bulkPad, setBulkPad] = useState(true);
  const [bulkArea, setBulkArea] = useState('');
  const [bulkCapacity, setBulkCapacity] = useState('4');
  const [bulkError, setBulkError] = useState('');

  // Modal Quick Reservasi
  const [reserveTarget, setReserveTarget] = useState<TableRecord | null>(null);
  const [reserveName, setReserveName] = useState('');
  const [reserveNote, setReserveNote] = useState('');
  const [reserveError, setReserveError] = useState('');

  const enrichedTables = useMemo(() => {
    return sortTablesNaturally(tables).map((table) => ({
      table,
      occupancy: getTableOccupancy(table, orders),
    }));
  }, [tables, orders]);

  const stats = useMemo(() => {
    const activeRows = enrichedTables.filter((r) => r.table.active);
    return {
      totalActive: activeRows.length,
      available: activeRows.filter((r) => r.occupancy.status === 'tersedia').length,
      dipesan: activeRows.filter((r) => r.occupancy.status === 'dipesan').length,
      reservasi: activeRows.filter((r) => r.occupancy.status === 'reservasi').length,
    };
  }, [enrichedTables]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedTables.filter(({ table, occupancy }) => {
      if (statusFilter !== 'all' && occupancy.status !== statusFilter) return false;
      if (q) {
        const hay = `${table.number} ${table.area || ''} ${occupancy.by || ''} ${occupancy.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedTables, searchQuery, statusFilter]);

  const openCreateModal = () => {
    setEditingTable(null);
    setFormNumber('');
    setFormArea('');
    setFormCapacity('4');
    setFormStatus('tersedia');
    setFormReservedBy('');
    setFormReservedNote('');
    setFormActive(true);
    setFormError('');
    setEditorOpen(true);
  };

  const openEditModal = (table: TableRecord) => {
    setEditingTable(table);
    setFormNumber(table.number);
    setFormArea(table.area || '');
    setFormCapacity(String(table.capacity || 4));
    setFormStatus(table.status);
    setFormReservedBy(table.reservedBy || '');
    setFormReservedNote(table.reservedNote || '');
    setFormActive(table.active);
    setFormError('');
    setEditorOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedNumber = formNumber.trim();
    if (!cleanedNumber) {
      setFormError('Nomor meja wajib diisi.');
      return;
    }

    const norm = normalizeTableNumber(cleanedNumber);
    const duplicate = tables.some(
      (t) => t.id !== editingTable?.id && normalizeTableNumber(t.number) === norm,
    );
    if (duplicate) {
      setFormError(`Nomor meja "${cleanedNumber}" sudah ada.`);
      return;
    }

    const capacity = Math.max(1, Math.min(200, Math.round(Number(formCapacity) || 4)));
    const isAvailable = formStatus === 'tersedia';
    const record: TableRecord = {
      id: editingTable ? editingTable.id : `tbl-${Date.now()}`,
      number: cleanedNumber,
      area: formArea.trim() || undefined,
      capacity,
      status: formStatus,
      reservedBy: !isAvailable ? formReservedBy.trim() || undefined : undefined,
      reservedNote: !isAvailable ? formReservedNote.trim() || undefined : undefined,
      activeOrderId:
        !isAvailable && editingTable?.status === formStatus
          ? editingTable.activeOrderId
          : undefined,
      active: formActive,
    };

    onSaveTable(record, !editingTable);
    setEditorOpen(false);
  };

  const bulkPreview = useMemo(() => {
    const start = Number.parseInt(bulkStart, 10);
    const end = Number.parseInt(bulkEnd, 10);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) {
      return { valid: false, candidates: [] as string[], duplicates: 0, sample: '' };
    }
    if (end - start + 1 > 100) {
      return { valid: false, candidates: [] as string[], duplicates: 0, sample: '' };
    }

    const existingSet = new Set(tables.map((t) => normalizeTableNumber(t.number)));
    const candidates: string[] = [];
    let duplicates = 0;

    for (let i = start; i <= end; i += 1) {
      const label = formatNumberWithPadding(bulkPrefix, i, bulkPad);
      const norm = normalizeTableNumber(label);
      if (!label) continue;
      if (existingSet.has(norm) || candidates.some((c) => normalizeTableNumber(c) === norm)) {
        duplicates += 1;
        continue;
      }
      candidates.push(label);
    }

    const firstSample = formatNumberWithPadding(bulkPrefix, start, bulkPad);
    const lastSample = formatNumberWithPadding(bulkPrefix, end, bulkPad);
    const sample = start === end ? firstSample : `${firstSample} s.d. ${lastSample}`;
    return { valid: true, candidates, duplicates, sample };
  }, [bulkPrefix, bulkStart, bulkEnd, bulkPad, tables]);

  const handleBulkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const start = Number.parseInt(bulkStart, 10);
    const end = Number.parseInt(bulkEnd, 10);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) {
      setBulkError('Rentang nomor meja tidak valid. Pastikan nomor akhir ≥ nomor awal.');
      return;
    }
    if (end - start + 1 > 100) {
      setBulkError('Maksimal membuat 100 nomor meja sekaligus.');
      return;
    }
    if (bulkPreview.candidates.length === 0) {
      setBulkError('Semua nomor meja pada rentang tersebut sudah terdaftar.');
      return;
    }

    const now = Date.now();
    const capacity = Math.max(1, Math.min(200, Math.round(Number(bulkCapacity) || 4)));
    const area = bulkArea.trim() || undefined;
    const created: TableRecord[] = bulkPreview.candidates.map((label, idx) => ({
      id: `tbl-${now}-${idx}`,
      number: label,
      area,
      capacity,
      status: 'tersedia',
      active: true,
    }));

    onBulkCreateTables(created);
    setBulkOpen(false);
    setBulkError('');
  };

  const openReserveModal = (table: TableRecord) => {
    setReserveTarget(table);
    setReserveName(table.reservedBy || '');
    setReserveNote(table.reservedNote || '');
    setReserveError('');
  };

  const handleReserveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reserveTarget) return;
    if (!reserveName.trim()) {
      setReserveError('Nama pemesan / reservasi wajib diisi.');
      return;
    }
    onUpdateTableStatus(reserveTarget.id, 'reservasi', {
      reservedBy: reserveName.trim(),
      reservedNote: reserveNote.trim() || undefined,
    });
    setReserveTarget(null);
  };

  return (
    <>
      <div className="space-y-5">
        {/* Tab Menu Pengaturan Meja */}
        <div
          role="tablist"
          aria-label="Tab pengaturan meja"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'meja'}
            onClick={() => setActiveTab('meja')}
            className={`px-4 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'meja'
                ? 'bg-[#0F5132] text-white'
                : 'bg-white border border-[#E4E7EC] text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827]'
            }`}
          >
            Daftar Meja ({tables.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'area'}
            onClick={() => setActiveTab('area')}
            className={`px-4 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'area'
                ? 'bg-[#0F5132] text-white'
                : 'bg-white border border-[#E4E7EC] text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827]'
            }`}
          >
            Area / Lokasi ({tableAreas.length})
          </button>
        </div>

        {activeTab === 'area' ? (
          <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden max-w-3xl">
            <div className="p-5 border-b border-[#E4E7EC]">
              <h2 className="font-display text-[16px] font-semibold text-[#111827]">
                Daftar Area / Lokasi Meja
              </h2>
              <p className="text-[13px] text-[#6B7280] mt-0.5">
                Nilai yang ditambahkan di sini akan menjadi pilihan dropdown pada kolom{' '}
                <strong className="text-[#374151]">Area / Lokasi</strong> saat menambah atau
                mengubah meja.
              </p>
            </div>

            <div className="p-5 space-y-4">
              {areaError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[12.5px] font-medium text-[#BE123C]"
                >
                  {areaError}
                </div>
              )}

              <form onSubmit={handleAddArea} noValidate className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={newAreaName}
                  onChange={(e) => {
                    setNewAreaName(e.target.value);
                    if (areaError) setAreaError('');
                  }}
                  maxLength={80}
                  placeholder="Contoh: Indoor, Outdoor, VIP, Rooftop..."
                  aria-label="Nama area atau lokasi baru"
                  className="flex-1 h-10 px-3.5 rounded-lg border border-[#D0D5DD] bg-white text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Area</span>
                </button>
              </form>

              {tableAreas.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#D0D5DD] bg-[#F8F9FA] px-4 py-8 text-center">
                  <p className="text-[14px] font-medium text-[#111827]">
                    Belum ada area / lokasi
                  </p>
                  <p className="text-[12.5px] text-[#6B7280] mt-1">
                    Tambahkan nama area di atas agar muncul di pilihan dropdown meja.
                  </p>
                </div>
              ) : (
                <div className="border border-[#E4E7EC] rounded-lg overflow-hidden">
                  <table className="w-full text-[13.5px]">
                    <thead>
                      <tr className="bg-[#F8F9FA] text-[#4B5563] text-left border-b border-[#E4E7EC]">
                        <th className="px-4 py-2.5 font-medium">Nama Area / Lokasi</th>
                        <th className="px-4 py-2.5 font-medium w-32 text-right">Jumlah Meja</th>
                        <th className="px-4 py-2.5 font-medium w-36 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2F4F7]">
                      {tableAreas.map((areaName) => {
                        const isEditing = editingAreaOriginal === areaName;
                        const count = tableCountByArea[areaName] || 0;
                        return (
                          <tr key={areaName} className="hover:bg-[#F8F9FA]/70">
                            <td className="px-4 py-2.5">
                              {isEditing ? (
                                <input
                                  type="text"
                                  value={editingAreaValue}
                                  onChange={(e) => {
                                    setEditingAreaValue(e.target.value);
                                    if (areaError) setAreaError('');
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveEditArea(areaName);
                                    } else if (e.key === 'Escape') {
                                      handleCancelEditArea();
                                    }
                                  }}
                                  maxLength={80}
                                  autoFocus
                                  aria-label={`Ubah nama area ${areaName}`}
                                  className="w-full h-9 px-3 rounded-lg border border-[#0F5132] bg-white text-[13.5px] text-[#111827] focus:outline-none"
                                />
                              ) : (
                                <span className="font-medium text-[#111827]">{areaName}</span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#6B7280] whitespace-nowrap">
                              {count} meja
                            </td>
                            <td className="px-4 py-2.5 text-right whitespace-nowrap">
                              {isEditing ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveEditArea(areaName)}
                                    className="text-[12.5px] font-semibold text-[#0F5132] hover:underline cursor-pointer"
                                  >
                                    Simpan
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleCancelEditArea}
                                    className="text-[12.5px] font-medium text-[#6B7280] hover:text-[#111827] hover:underline cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditArea(areaName)}
                                    aria-label={`Ubah area ${areaName}`}
                                    className="p-1.5 rounded-lg border border-[#E4E7EC] bg-white hover:bg-[#F2F4F7] text-[#374151] cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteArea(areaName)}
                                    aria-label={`Hapus area ${areaName}`}
                                    className="p-1.5 rounded-lg border border-[#FECDD3] bg-white hover:bg-[#FFF1F2] text-[#BE123C] cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        ) : (
          <>
        {/* Ringkasan Status Meja */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
            <p className="text-[12.5px] font-medium text-[#6B7280]">Total Meja Aktif</p>
            <p className="font-mono text-[24px] font-semibold text-[#111827] tabular-nums mt-1">
              {stats.totalActive}
            </p>
          </div>
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
            <p className="text-[12.5px] font-medium text-[#0F5132]">Tersedia</p>
            <p className="font-mono text-[24px] font-semibold text-[#0F5132] tabular-nums mt-1">
              {stats.available}
            </p>
          </div>
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
            <p className="text-[12.5px] font-medium text-[#92400E]">Dipesan</p>
            <p className="font-mono text-[24px] font-semibold text-[#B45309] tabular-nums mt-1">
              {stats.dipesan}
            </p>
          </div>
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-4">
            <p className="text-[12.5px] font-medium text-[#BE123C]">Reservasi</p>
            <p className="font-mono text-[24px] font-semibold text-[#BE123C] tabular-nums mt-1">
              {stats.reservasi}
            </p>
          </div>
        </section>

        {/* Toolbar & Filter */}
        <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#E4E7EC] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nomor atau area meja..."
                  className="w-full h-9 pl-10 pr-4 rounded-lg bg-white border border-[#D0D5DD] text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | TableStatus)}
                aria-label="Filter status meja"
                className="h-9 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[13.5px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
              >
                <option value="all">Semua Status</option>
                <option value="tersedia">Tersedia</option>
                <option value="dipesan">Dipesan</option>
                <option value="reservasi">Reservasi</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setBulkError('');
                  setBulkOpen(true);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#111827] transition-colors cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                <span>Buat Meja Otomatis</span>
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Meja</span>
              </button>
            </div>
          </div>

          {/* Info perilaku kunci otomatis */}
          <div className="px-4 sm:px-5 py-2.5 bg-[#F8F9FA] border-b border-[#E4E7EC] text-[12.5px] text-[#4B5563]">
            Meja berstatus <strong className="text-[#92400E]">Dipesan</strong> atau{' '}
            <strong className="text-[#BE123C]">Reservasi</strong> otomatis tidak dapat dipilih kasir
            di Point of Sale maupun Input Pesanan sampai statusnya dikosongkan kembali.
          </div>

          {/* Tabel Daftar Meja */}
          {filteredRows.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-[15px] font-semibold text-[#111827]">
                {tables.length === 0 ? 'Belum ada nomor meja' : 'Meja tidak ditemukan'}
              </p>
              <p className="text-[13px] text-[#6B7280] mt-1 max-w-md mx-auto">
                {tables.length === 0
                  ? 'Tambahkan meja satu per satu atau gunakan "Buat Meja Otomatis" untuk membuat Meja 01 s.d. Meja 10 sekaligus.'
                  : 'Ubah kata kunci pencarian atau pilih filter status lain.'}
              </p>
              {tables.length === 0 && (
                <div className="mt-4 flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setBulkError('');
                      setBulkOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#111827] cursor-pointer"
                  >
                    <Layers className="w-4 h-4" />
                    <span>Buat Meja Otomatis</span>
                  </button>
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Meja</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead>
                  <tr className="bg-[#F8F9FA] text-[#4B5563] text-left border-b border-[#E4E7EC]">
                    <th className="px-4 sm:px-5 py-3 font-medium">Nomor Meja</th>
                    <th className="px-4 py-3 font-medium">Area</th>
                    <th className="px-4 py-3 font-medium">Kapasitas</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Atas Nama / Catatan</th>
                    <th className="px-4 py-3 font-medium text-center">Aktif</th>
                    <th className="px-4 sm:px-5 py-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F4F7]">
                  {filteredRows.map(({ table, occupancy }) => (
                    <tr
                      key={table.id}
                      className={`hover:bg-[#F8F9FA]/70 transition-colors ${
                        !table.active ? 'opacity-60' : ''
                      }`}
                    >
                      <td className="px-4 sm:px-5 py-3 font-semibold text-[#111827] whitespace-nowrap">
                        {table.number}
                      </td>
                      <td className="px-4 py-3 text-[#4B5563] whitespace-nowrap">
                        {table.area || <span className="text-[#9CA3AF]">-</span>}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#374151] whitespace-nowrap">
                        {table.capacity} kursi
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold border ${STATUS_BADGE[occupancy.status]}`}
                        >
                          {STATUS_LABEL[occupancy.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#374151] min-w-[180px]">
                        {occupancy.by || occupancy.note ? (
                          <div className="space-y-0.5">
                            {occupancy.by && (
                              <p className="font-medium text-[#111827] leading-snug">
                                {occupancy.by}
                              </p>
                            )}
                            {occupancy.note && (
                              <p className="text-[12px] text-[#6B7280] leading-snug">
                                {occupancy.note}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#9CA3AF]">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={table.active}
                          onChange={() => onToggleActive(table.id)}
                          aria-label={`Aktifkan ${table.number}`}
                          className="w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132] cursor-pointer"
                        />
                      </td>
                      <td className="px-4 sm:px-5 py-3">
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          {occupancy.unavailable ? (
                            <button
                              type="button"
                              onClick={() => onUpdateTableStatus(table.id, 'tersedia')}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#C6DED0] bg-[#EBF3EE] hover:bg-[#DCECE2] text-[12px] font-semibold text-[#0F5132] cursor-pointer"
                              title="Tandai meja kosong agar dapat dipilih kasir lagi"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Kosongkan</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openReserveModal(table)}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[12px] font-semibold text-[#BE123C] cursor-pointer"
                            >
                              <CalendarClock className="w-3.5 h-3.5" />
                              <span>Reservasi</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(table)}
                            aria-label={`Ubah ${table.number}`}
                            className="p-1.5 rounded-lg border border-[#E4E7EC] bg-white hover:bg-[#F2F4F7] text-[#374151] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTable(table.id)}
                            aria-label={`Hapus ${table.number}`}
                            className="p-1.5 rounded-lg border border-[#FECDD3] bg-white hover:bg-[#FFF1F2] text-[#BE123C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
          </>
        )}
      </div>

      {/* Modal Tambah / Ubah Meja */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="table-editor-title"
        >
          <form
            onSubmit={handleSaveForm}
            noValidate
            className="bg-white border border-[#E4E7EC] rounded-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
              <h3
                id="table-editor-title"
                className="font-display text-[16px] font-semibold text-[#111827]"
              >
                {editingTable ? 'Ubah Nomor Meja' : 'Tambah Nomor Meja'}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Tutup dialog"
                className="p-1 rounded-md text-[#6B7280] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[12.5px] font-medium text-[#BE123C]"
                >
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="tbl-number"
                  className="block text-[13px] font-medium text-[#374151] mb-1.5"
                >
                  Nomor / Nama Meja <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  id="tbl-number"
                  type="text"
                  required
                  value={formNumber}
                  onChange={(e) => {
                    setFormNumber(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Contoh: Meja 01"
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="tbl-area"
                    className="block text-[13px] font-medium text-[#374151] mb-1.5"
                  >
                    Area / Lokasi (Opsional)
                  </label>
                  <select
                    id="tbl-area"
                    value={formArea}
                    onChange={(e) => setFormArea(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-[14px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
                  >
                    <option value="">-- Pilih Area / Lokasi --</option>
                    {tableAreas.map((areaName) => (
                      <option key={areaName} value={areaName}>
                        {areaName}
                      </option>
                    ))}
                    {formArea && !tableAreas.includes(formArea) && (
                      <option value={formArea}>{formArea} (belum terdaftar)</option>
                    )}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="tbl-capacity"
                    className="block text-[13px] font-medium text-[#374151] mb-1.5"
                  >
                    Kapasitas Kursi
                  </label>
                  <input
                    id="tbl-capacity"
                    type="number"
                    min={1}
                    max={200}
                    value={formCapacity}
                    onChange={(e) => setFormCapacity(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="tbl-status"
                  className="block text-[13px] font-medium text-[#374151] mb-1.5"
                >
                  Status Meja
                </label>
                <select
                  id="tbl-status"
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as TableStatus)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-[14px] focus:border-[#0F5132] focus:outline-none cursor-pointer"
                >
                  <option value="tersedia">Tersedia (dapat dipilih kasir)</option>
                  <option value="dipesan">Dipesan (dikunci dari kasir)</option>
                  <option value="reservasi">Reservasi (dikunci dari kasir)</option>
                </select>
              </div>

              {formStatus !== 'tersedia' && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label
                      htmlFor="tbl-reserved-by"
                      className="block text-[13px] font-medium text-[#374151] mb-1.5"
                    >
                      Atas Nama
                    </label>
                    <input
                      id="tbl-reserved-by"
                      type="text"
                      value={formReservedBy}
                      onChange={(e) => setFormReservedBy(e.target.value)}
                      placeholder="Contoh: Ibu Rina"
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tbl-reserved-note"
                      className="block text-[13px] font-medium text-[#374151] mb-1.5"
                    >
                      Jam / Catatan
                    </label>
                    <input
                      id="tbl-reserved-note"
                      type="text"
                      value={formReservedNote}
                      onChange={(e) => setFormReservedNote(e.target.value)}
                      placeholder="Contoh: Reservasi jam 19:00 · 6 orang"
                      className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
                />
                <span className="text-[13.5px] text-[#374151]">
                  Tampilkan meja ini pada pilihan kasir
                </span>
              </label>
            </div>

            <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-semibold cursor-pointer"
              >
                {editingTable ? 'Simpan Perubahan' : 'Tambah Meja'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Buat Meja Otomatis */}
      {bulkOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="table-bulk-title"
        >
          <form
            onSubmit={handleBulkSubmit}
            noValidate
            className="bg-white border border-[#E4E7EC] rounded-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
              <h3
                id="table-bulk-title"
                className="font-display text-[16px] font-semibold text-[#111827]"
              >
                Buat Meja Otomatis
              </h3>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                aria-label="Tutup dialog"
                className="p-1 rounded-md text-[#6B7280] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {bulkError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[12.5px] font-medium text-[#BE123C]"
                >
                  {bulkError}
                </div>
              )}

              <div>
                <label
                  htmlFor="bulk-prefix"
                  className="block text-[13px] font-medium text-[#374151] mb-1.5"
                >
                  Awalan Nama Meja
                </label>
                <input
                  id="bulk-prefix"
                  type="text"
                  value={bulkPrefix}
                  onChange={(e) => {
                    setBulkPrefix(e.target.value);
                    if (bulkError) setBulkError('');
                  }}
                  placeholder="Meja "
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="bulk-start"
                    className="block text-[13px] font-medium text-[#374151] mb-1.5"
                  >
                    Nomor Awal
                  </label>
                  <input
                    id="bulk-start"
                    type="number"
                    min={0}
                    value={bulkStart}
                    onChange={(e) => {
                      setBulkStart(e.target.value);
                      if (bulkError) setBulkError('');
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="bulk-end"
                    className="block text-[13px] font-medium text-[#374151] mb-1.5"
                  >
                    Nomor Akhir
                  </label>
                  <input
                    id="bulk-end"
                    type="number"
                    min={0}
                    value={bulkEnd}
                    onChange={(e) => {
                      setBulkEnd(e.target.value);
                      if (bulkError) setBulkError('');
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="bulk-area"
                    className="block text-[13px] font-medium text-[#374151] mb-1.5"
                  >
                    Area (Opsional)
                  </label>
                  <select
                    id="bulk-area"
                    value={bulkArea}
                    onChange={(e) => setBulkArea(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white text-[14px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
                  >
                    <option value="">-- Tanpa Area --</option>
                    {tableAreas.map((areaName) => (
                      <option key={areaName} value={areaName}>
                        {areaName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="bulk-cap"
                    className="block text-[13px] font-medium text-[#374151] mb-1.5"
                  >
                    Kapasitas Kursi
                  </label>
                  <input
                    id="bulk-cap"
                    type="number"
                    min={1}
                    max={200}
                    value={bulkCapacity}
                    onChange={(e) => setBulkCapacity(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={bulkPad}
                  onChange={(e) => setBulkPad(e.target.checked)}
                  className="w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
                />
                <span className="text-[13.5px] text-[#374151]">
                  Format angka 2 digit (01, 02, ... 10)
                </span>
              </label>

              {bulkPreview.valid && (
                <div className="p-3.5 rounded-lg bg-[#F8F9FA] border border-[#E4E7EC] text-[12.5px] text-[#374151] space-y-1">
                  <p>
                    Pratinjau: <strong className="text-[#111827]">{bulkPreview.sample}</strong>
                  </p>
                  <p className="text-[#4B5563]">
                    Akan membuat{' '}
                    <strong className="text-[#0F5132] tabular-nums">
                      {bulkPreview.candidates.length} meja baru
                    </strong>
                    {bulkPreview.duplicates > 0
                      ? ` (${bulkPreview.duplicates} nomor sudah ada dan dilewati)`
                      : '.'}
                  </p>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-semibold cursor-pointer"
              >
                Buat {bulkPreview.valid ? bulkPreview.candidates.length : ''} Meja
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Quick Reservasi */}
      {reserveTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="table-reserve-title"
        >
          <form
            onSubmit={handleReserveSubmit}
            noValidate
            className="bg-white border border-[#E4E7EC] rounded-xl w-full max-w-sm overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
              <h3
                id="table-reserve-title"
                className="font-display text-[16px] font-semibold text-[#111827]"
              >
                Reservasi {reserveTarget.number}
              </h3>
              <button
                type="button"
                onClick={() => setReserveTarget(null)}
                aria-label="Tutup dialog"
                className="p-1 rounded-md text-[#6B7280] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {reserveError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[12.5px] font-medium text-[#BE123C]"
                >
                  {reserveError}
                </div>
              )}
              <div>
                <label
                  htmlFor="res-name"
                  className="block text-[13px] font-medium text-[#374151] mb-1.5"
                >
                  Nama Pemesan <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  id="res-name"
                  type="text"
                  required
                  value={reserveName}
                  onChange={(e) => {
                    setReserveName(e.target.value);
                    if (reserveError) setReserveError('');
                  }}
                  placeholder="Contoh: Bpk. Hendra"
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="res-note"
                  className="block text-[13px] font-medium text-[#374151] mb-1.5"
                >
                  Jam / Catatan (Opsional)
                </label>
                <input
                  id="res-note"
                  type="text"
                  value={reserveNote}
                  onChange={(e) => setReserveNote(e.target.value)}
                  placeholder="Contoh: Jam 19:00 · 4 orang"
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setReserveTarget(null)}
                className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#BE123C] hover:bg-[#9F1239] text-white text-[13px] font-semibold cursor-pointer"
              >
                Simpan Reservasi
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
