import { useMemo, useState, type FormEvent } from 'react';
import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { INITIAL_SETTINGS } from '../data/mockData';
import type { EquipmentNeed, EquipmentPriority, EquipmentStatus, GlobalSettings } from '../types';
import { downloadCsv, formatRupiah, formatShortDate } from '../utils/format';

interface PerlengkapanPageProps {
  equipmentNeeds: EquipmentNeed[];
  settings?: GlobalSettings;
  onSaveEquipmentNeed: (item: EquipmentNeed, isNew: boolean) => void;
  onDeleteEquipmentNeed: (equipmentId: string) => void;
}

const PRIORITIES: EquipmentPriority[] = ['Tinggi', 'Sedang', 'Rendah'];
const STATUSES: EquipmentStatus[] = ['Perlu Dibeli', 'Dipesan', 'Tersedia'];

const PRIORITY_TEXT_CLASS: Record<EquipmentPriority, string> = {
  Tinggi: 'text-[#BE123C] font-medium',
  Sedang: 'text-[#B45309] font-medium',
  Rendah: 'text-[#4B5563]',
};

const STATUS_SELECT_CLASS: Record<EquipmentStatus, string> = {
  'Perlu Dibeli': 'text-[#BE123C] font-medium',
  Dipesan: 'text-[#B45309] font-medium',
  Tersedia: 'text-[#15803D] font-medium',
};

export function PerlengkapanPage({
  equipmentNeeds,
  settings,
  onSaveEquipmentNeed,
  onDeleteEquipmentNeed,
}: PerlengkapanPageProps) {
  const configuredCategories =
    settings?.equipmentCategories?.length
      ? settings.equipmentCategories
      : INITIAL_SETTINGS.equipmentCategories;
  const configuredUnits =
    settings?.equipmentUnits?.length
      ? settings.equipmentUnits
      : INITIAL_SETTINGS.equipmentUnits;
  const requirePrice =
    settings?.requireEquipmentEstimatedPrice ?? INITIAL_SETTINGS.requireEquipmentEstimatedPrice;

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | EquipmentStatus>(() =>
    settings?.hideCompletedEquipmentByDefault ? 'pending' : 'all',
  );
  const [priorityFilter, setPriorityFilter] = useState<'all' | EquipmentPriority>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EquipmentNeed | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Alat Masak');
  const [qtyInput, setQtyInput] = useState('1');
  const [unit, setUnit] = useState('unit');
  const [priceInput, setPriceInput] = useState('');
  const [priority, setPriority] = useState<EquipmentPriority>('Sedang');
  const [status, setStatus] = useState<EquipmentStatus>('Perlu Dibeli');
  const [neededDate, setNeededDate] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');

  const allCategories = useMemo(() => {
    const set = new Set<string>(configuredCategories);
    equipmentNeeds.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [configuredCategories, equipmentNeeds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const priorityRank: Record<EquipmentPriority, number> = { Tinggi: 0, Sedang: 1, Rendah: 2 };
    return [...equipmentNeeds]
      .filter((item) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (statusFilter === 'pending' && item.status === 'Tersedia') return false;
        if (statusFilter !== 'all' && statusFilter !== 'pending' && item.status !== statusFilter) {
          return false;
        }
        if (priorityFilter !== 'all' && item.priority !== priorityFilter) return false;
        if (q) {
          const hay = `${item.name} ${item.category} ${item.note || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'Tersedia' && b.status !== 'Tersedia') return 1;
        if (a.status !== 'Tersedia' && b.status === 'Tersedia') return -1;
        return priorityRank[a.priority] - priorityRank[b.priority];
      });
  }, [equipmentNeeds, search, categoryFilter, statusFilter, priorityFilter]);

  const totalItems = equipmentNeeds.length;
  const pendingItems = equipmentNeeds.filter((i) => i.status !== 'Tersedia');
  const pendingBudget = pendingItems.reduce(
    (sum, i) => sum + (i.estimatedPrice || 0) * Math.max(1, i.qty),
    0,
  );

  const openCreateModal = () => {
    const defCat = settings?.defaultEquipmentCategory;
    const defUnit = settings?.defaultEquipmentUnit;
    setEditingItem(null);
    setName('');
    setCategory(defCat && allCategories.includes(defCat) ? defCat : allCategories[0] || 'Lainnya');
    setQtyInput('1');
    setUnit(defUnit || configuredUnits[0] || 'unit');
    setPriceInput('');
    setPriority(settings?.defaultEquipmentPriority || INITIAL_SETTINGS.defaultEquipmentPriority);
    setStatus(settings?.defaultEquipmentStatus || INITIAL_SETTINGS.defaultEquipmentStatus);
    setNeededDate('');
    setNote('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (item: EquipmentNeed) => {
    setEditingItem(item);
    setName(item.name);
    setCategory(item.category || 'Lainnya');
    setQtyInput(String(item.qty));
    setUnit(item.unit || 'unit');
    setPriceInput(item.estimatedPrice !== undefined ? String(item.estimatedPrice) : '');
    setPriority(item.priority);
    setStatus(item.status);
    setNeededDate(item.neededDate || '');
    setNote(item.note || '');
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Nama perlengkapan wajib diisi.');
      return;
    }
    const qty = Math.max(1, Math.round(Number(qtyInput) || 1));
    const estPrice = priceInput.trim() ? Math.max(0, Math.round(Number(priceInput) || 0)) : undefined;
    if (requirePrice && (!estPrice || estPrice <= 0)) {
      setFormError('Estimasi harga satuan wajib diisi sesuai pengaturan perlengkapan.');
      return;
    }

    const record: EquipmentNeed = {
      id: editingItem ? editingItem.id : `eqp-${Date.now()}`,
      name: name.trim(),
      category: category.trim() || 'Lainnya',
      qty,
      unit: unit.trim() || 'unit',
      estimatedPrice: estPrice && estPrice > 0 ? estPrice : undefined,
      priority,
      status,
      neededDate: neededDate.trim() || undefined,
      note: note.trim() || undefined,
    };

    onSaveEquipmentNeed(record, !editingItem);
    setModalOpen(false);
  };

  const handleExportCsv = () => {
    downloadCsv(
      'list-kebutuhan-perlengkapan.csv',
      ['Nama Perlengkapan', 'Kategori', 'Jumlah', 'Satuan', 'Estimasi Satuan', 'Subtotal Estimasi', 'Prioritas', 'Status', 'Target Tanggal', 'Catatan'],
      filtered.map((item) => [
        item.name,
        item.category,
        item.qty,
        item.unit,
        item.estimatedPrice ?? 0,
        (item.estimatedPrice ?? 0) * item.qty,
        item.priority,
        item.status,
        item.neededDate || '-',
        item.note || '-',
      ]),
    );
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5">
          <p className="text-[12.5px] font-medium text-[#6B7280]">Total Item Perlengkapan</p>
          <p className="mt-1 font-mono text-[22px] font-semibold tabular-nums text-[#111827]">
            {totalItems}
          </p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5">
          <p className="text-[12.5px] font-medium text-[#6B7280]">Belum Terpenuhi</p>
          <p className="mt-1 font-mono text-[22px] font-semibold tabular-nums text-[#B45309]">
            {pendingItems.length}
          </p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5">
          <p className="text-[12.5px] font-medium text-[#6B7280]">Estimasi Anggaran Kebutuhan</p>
          <p className="mt-1 font-mono text-[22px] font-semibold tabular-nums text-[#0F5132]">
            {formatRupiah(pendingBudget)}
          </p>
        </div>
      </div>

      {/* Filter & Actions */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          <div className="relative lg:col-span-3">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari perlengkapan..."
              className="w-full h-10 pl-10 pr-4 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
          <div className="lg:col-span-2">
            <select
              aria-label="Filter kategori perlengkapan"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="all">Semua Kategori</option>
              {allCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <select
              aria-label="Filter status perlengkapan"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'pending' | EquipmentStatus)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="all">Semua Status</option>
              <option value="pending">Belum Tersedia</option>
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <select
              aria-label="Filter prioritas"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'all' | EquipmentPriority)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="all">Semua Prioritas</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] disabled:opacity-50 text-[13px] font-medium text-[#111827] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="h-10 px-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Kebutuhan</span>
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[940px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                <th className="py-3 px-5">Nama Perlengkapan</th>
                <th className="py-3 px-4">Kategori</th>
                <th className="py-3 px-4 text-right">Jumlah</th>
                <th className="py-3 px-4 text-right">Estimasi Total</th>
                <th className="py-3 px-4">Prioritas</th>
                <th className="py-3 px-4">Target Tanggal</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-5 text-center text-[#6B7280]">
                    {equipmentNeeds.length === 0 ? (
                      <div className="space-y-3">
                        <p>Belum ada daftar kebutuhan perlengkapan yang dicatat.</p>
                        <button
                          type="button"
                          onClick={openCreateModal}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Catat Kebutuhan Pertama</span>
                        </button>
                      </div>
                    ) : (
                      'Tidak ada perlengkapan yang cocok dengan filter pencarian.'
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const estTotal = item.estimatedPrice
                    ? item.estimatedPrice * Math.max(1, item.qty)
                    : 0;
                  return (
                    <tr key={item.id} className="hover:bg-[#F8F9FA] transition-colors">
                      <td className="py-3.5 px-5">
                        <p
                          className={`font-medium ${
                            item.status === 'Tersedia' ? 'text-[#6B7280] line-through' : 'text-[#111827]'
                          }`}
                        >
                          {item.name}
                        </p>
                        {item.note && (
                          <p className="text-[12px] text-[#6B7280] truncate max-w-[260px]">
                            {item.note}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-[#4B5563]">{item.category}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-[#111827]">
                        {item.qty} {item.unit}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#111827]">
                        {estTotal > 0 ? formatRupiah(estTotal) : '-'}
                      </td>
                      <td className={`py-3.5 px-4 whitespace-nowrap ${PRIORITY_TEXT_CLASS[item.priority]}`}>
                        {item.priority}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-[#4B5563] whitespace-nowrap">
                        {item.neededDate ? formatShortDate(item.neededDate) : '-'}
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          aria-label={`Ubah status ${item.name}`}
                          value={item.status}
                          onChange={(e) =>
                            onSaveEquipmentNeed(
                              { ...item, status: e.target.value as EquipmentStatus },
                              false,
                            )
                          }
                          className={`bg-transparent border border-[#E4E7EC] rounded-md px-2.5 py-1 text-[12.5px] focus:border-[#0F5132] focus:outline-none cursor-pointer ${STATUS_SELECT_CLASS[item.status]}`}
                        >
                          {STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={`Ubah ${item.name}`}
                            className="p-1.5 rounded-md text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEquipmentNeed(item.id)}
                            aria-label={`Hapus ${item.name}`}
                            className="p-1.5 rounded-md text-[#6B7280] hover:bg-[#FFF1F2] hover:text-[#BE123C] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Tambah / Ubah Perlengkapan */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="eqp-modal-title"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
              <h2 id="eqp-modal-title" className="font-display text-[16px] font-semibold text-[#111827]">
                {editingItem ? 'Ubah Kebutuhan Perlengkapan' : 'Tambah Kebutuhan Perlengkapan'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal perlengkapan"
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F2F4F7] hover:text-[#111827] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              {formError && (
                <p className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[13px] font-medium text-[#BE123C]">
                  {formError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="eqp-name" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Nama Perlengkapan <span className="text-[#BE123C]">*</span>
                  </label>
                  <input
                    id="eqp-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Kompor Gas 2 Tungku / Box Container 50L"
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="eqp-cat" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Kategori
                  </label>
                  <select
                    id="eqp-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
                  >
                    {allCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="eqp-priority" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Prioritas
                  </label>
                  <select
                    id="eqp-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as EquipmentPriority)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="eqp-qty" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Jumlah <span className="text-[#BE123C]">*</span>
                  </label>
                  <input
                    id="eqp-qty"
                    type="number"
                    min={1}
                    required
                    value={qtyInput}
                    onChange={(e) => setQtyInput(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[13.5px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="eqp-unit" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Satuan <span className="text-[#BE123C]">*</span>
                  </label>
                  <input
                    id="eqp-unit"
                    list="eqp-unit-options"
                    type="text"
                    required
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="unit, pcs, set..."
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
                  />
                  <datalist id="eqp-unit-options">
                    {configuredUnits.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="eqp-price" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Estimasi Harga Satuan (Rp) {requirePrice && <span className="text-[#BE123C]">*</span>}
                  </label>
                  <input
                    id="eqp-price"
                    type="number"
                    min={0}
                    required={requirePrice}
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    placeholder={requirePrice ? 'Wajib diisi' : 'Opsional'}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[13.5px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="eqp-date" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Target Tanggal Dibutuhkan
                  </label>
                  <input
                    id="eqp-date"
                    type="date"
                    value={neededDate}
                    onChange={(e) => setNeededDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] tabular-nums focus:border-[#0F5132] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="eqp-status" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Status Pengadaan
                  </label>
                  <select
                    id="eqp-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as EquipmentStatus)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="eqp-note" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Catatan / Tempat Pembelian
                  </label>
                  <textarea
                    id="eqp-note"
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Spesifikasi, merek, atau toko tujuan..."
                    className="w-full p-3 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none resize-none"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13.5px] font-medium text-[#374151] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-10 px-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-[13.5px] font-medium text-white cursor-pointer"
                >
                  {editingItem ? 'Simpan Perubahan' : 'Simpan Kebutuhan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
