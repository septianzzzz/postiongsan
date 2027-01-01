import { useMemo, useState, type FormEvent } from 'react';
import { Download, Minus, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { INITIAL_SETTINGS } from '../data/mockData';
import type { GlobalSettings, IngredientRecord } from '../types';
import { downloadCsv, formatRupiah, formatShortDate, getTodayIso } from '../utils/format';

interface BahanPageProps {
  ingredients: IngredientRecord[];
  settings?: GlobalSettings;
  onSaveIngredient: (item: IngredientRecord, isNew: boolean) => void;
  onDeleteIngredient: (ingredientId: string) => void;
}

export function BahanPage({
  ingredients,
  settings,
  onSaveIngredient,
  onDeleteIngredient,
}: BahanPageProps) {
  const configuredCategories =
    settings?.ingredientCategories?.length
      ? settings.ingredientCategories
      : INITIAL_SETTINGS.ingredientCategories;
  const configuredUnits =
    settings?.ingredientUnits?.length
      ? settings.ingredientUnits
      : INITIAL_SETTINGS.ingredientUnits;
  const stockStep = Math.max(0.1, Number(settings?.ingredientStockStep ?? INITIAL_SETTINGS.ingredientStockStep) || 1);
  const showLowStockAlert = settings?.showIngredientLowStockAlert ?? INITIAL_SETTINGS.showIngredientLowStockAlert;
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'aman' | 'menipis'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<IngredientRecord | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Bahan Pokok');
  const [stockInput, setStockInput] = useState('0');
  const [minStockInput, setMinStockInput] = useState('5');
  const [unit, setUnit] = useState('kg');
  const [formError, setFormError] = useState('');

  const allCategories = useMemo(() => {
    const set = new Set<string>(configuredCategories);
    ingredients.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [configuredCategories, ingredients]);

  const sortedIngredients = useMemo(
    () => [...ingredients].sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [ingredients],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedIngredients.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      const isLow = item.stock <= item.minStock;
      if (stockFilter === 'menipis' && !isLow) return false;
      if (stockFilter === 'aman' && isLow) return false;
      if (q) {
        const hay = `${item.name} ${item.category} ${item.supplier || ''} ${item.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedIngredients, search, categoryFilter, stockFilter]);

  const totalCount = ingredients.length;
  const lowCount = ingredients.filter((i) => i.stock <= i.minStock).length;
  const safeCount = totalCount - lowCount;

  const openCreateModal = () => {
    const defCat = settings?.defaultIngredientCategory;
    const defUnit = settings?.defaultIngredientUnit;
    const defMinStock = settings?.defaultIngredientMinStock ?? INITIAL_SETTINGS.defaultIngredientMinStock;
    setEditingItem(null);
    setName('');
    setCategory(defCat && allCategories.includes(defCat) ? defCat : allCategories[0] || 'Lainnya');
    setStockInput('0');
    setMinStockInput(String(defMinStock));
    setUnit(defUnit || configuredUnits[0] || 'kg');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (item: IngredientRecord) => {
    setEditingItem(item);
    setName(item.name);
    setCategory(item.category || 'Lainnya');
    setStockInput(String(item.stock));
    setMinStockInput(String(item.minStock));
    setUnit(item.unit || 'kg');
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Nama bahan wajib diisi.');
      return;
    }
    if (!unit.trim()) {
      setFormError('Satuan bahan wajib diisi.');
      return;
    }
    const stockNum = Math.max(0, Number(stockInput) || 0);
    const minStockNum = Math.max(0, Number(minStockInput) || 0);

    const record: IngredientRecord = {
      id: editingItem ? editingItem.id : `ing-${Date.now()}`,
      name: name.trim(),
      category: category.trim() || 'Lainnya',
      stock: stockNum,
      minStock: minStockNum,
      unit: unit.trim(),
      unitPrice: editingItem?.unitPrice,
      supplier: editingItem?.supplier,
      note: editingItem?.note,
      updatedDate: getTodayIso(),
    };

    onSaveIngredient(record, !editingItem);
    setModalOpen(false);
  };

  const handleAdjustStock = (item: IngredientRecord, delta: number) => {
    const nextStock = Math.max(0, Number((item.stock + delta).toFixed(2)));
    onSaveIngredient(
      {
        ...item,
        stock: nextStock,
        updatedDate: getTodayIso(),
      },
      false,
    );
  };

  const handleExportCsv = () => {
    downloadCsv(
      'daftar-bahan.csv',
      ['Nama Bahan', 'Kategori', 'Stok', 'Stok Minimum', 'Satuan', 'Status', 'Harga Satuan', 'Pemasok', 'Pembaruan'],
      filtered.map((item) => [
        item.name,
        item.category,
        item.stock,
        item.minStock,
        item.unit,
        item.stock <= 0 ? 'Habis' : item.stock <= item.minStock ? 'Stok Menipis' : 'Stok Aman',
        item.unitPrice ?? 0,
        item.supplier || '-',
        item.updatedDate || '-',
      ]),
    );
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5">
          <p className="text-[12.5px] font-medium text-[#6B7280]">Total Jenis Bahan</p>
          <p className="mt-1 font-mono text-[22px] font-semibold tabular-nums text-[#111827]">
            {totalCount}
          </p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5">
          <p className="text-[12.5px] font-medium text-[#6B7280]">Stok Aman</p>
          <p className="mt-1 font-mono text-[22px] font-semibold tabular-nums text-[#15803D]">
            {safeCount}
          </p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5">
          <p className="text-[12.5px] font-medium text-[#6B7280]">Stok Menipis / Habis</p>
          <p className="mt-1 font-mono text-[22px] font-semibold tabular-nums text-[#B45309]">
            {lowCount}
          </p>
        </div>
      </div>

      {showLowStockAlert && lowCount > 0 && (
        <div
          role="status"
          className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[13px] text-[#92400E]"
        >
          <span>
            Terdapat <strong className="font-mono tabular-nums">{lowCount}</strong> bahan yang stoknya sudah mencapai batas minimum atau habis.
          </span>
          {stockFilter !== 'menipis' && (
            <button
              type="button"
              onClick={() => setStockFilter('menipis')}
              className="text-left sm:text-right font-semibold text-[#B45309] hover:underline whitespace-nowrap cursor-pointer"
            >
              Tampilkan stok menipis
            </button>
          )}
        </div>
      )}

      {/* Filter & Actions */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          <div className="relative lg:col-span-4">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama bahan, kategori, pemasok..."
              className="w-full h-10 pl-10 pr-4 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
          <div className="lg:col-span-3">
            <select
              aria-label="Filter kategori bahan"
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
              aria-label="Filter status stok"
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as 'all' | 'aman' | 'menipis')}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="all">Semua Stok</option>
              <option value="aman">Stok Aman</option>
              <option value="menipis">Stok Menipis</option>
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
              <span>Tambah Bahan</span>
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                <th className="py-3 px-5">Nama Bahan</th>
                <th className="py-3 px-4">Kategori</th>
                <th className="py-3 px-4">Stok Saat Ini</th>
                <th className="py-3 px-4 text-right">Stok Min.</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Harga Satuan</th>
                <th className="py-3 px-4">Pemasok</th>
                <th className="py-3 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-5 text-center text-[#6B7280]">
                    {ingredients.length === 0 ? (
                      <div className="space-y-3">
                        <p>Belum ada data bahan baku yang tercatat.</p>
                        <button
                          type="button"
                          onClick={openCreateModal}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Catat Bahan Pertama</span>
                        </button>
                      </div>
                    ) : (
                      'Tidak ada bahan yang cocok dengan filter pencarian.'
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isEmpty = item.stock <= 0;
                  const isLow = item.stock <= item.minStock;
                  const statusText = isEmpty ? 'Habis' : isLow ? 'Stok Menipis' : 'Stok Aman';
                  const statusClass = isEmpty
                    ? 'text-[#BE123C] font-medium'
                    : isLow
                    ? 'text-[#B45309] font-medium'
                    : 'text-[#15803D] font-medium';

                  return (
                    <tr key={item.id} className="hover:bg-[#F8F9FA] transition-colors">
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-[#111827]">{item.name}</p>
                        {item.note && (
                          <p className="text-[12px] text-[#6B7280] truncate max-w-[240px]">
                            {item.note}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-[#4B5563]">{item.category}</td>
                      <td className="py-3.5 px-4">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleAdjustStock(item, -stockStep)}
                            disabled={item.stock <= 0}
                            aria-label={`Kurangi stok ${item.name} sebesar ${stockStep}`}
                            title={`Kurangi ${stockStep} ${item.unit}`}
                            className="w-7 h-7 rounded-md border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] disabled:opacity-40 inline-flex items-center justify-center text-[#374151] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono tabular-nums font-semibold text-[#111827] min-w-[72px] text-center">
                            {item.stock} {item.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAdjustStock(item, stockStep)}
                            aria-label={`Tambah stok ${item.name} sebesar ${stockStep}`}
                            title={`Tambah ${stockStep} ${item.unit}`}
                            className="w-7 h-7 rounded-md border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] inline-flex items-center justify-center text-[#374151] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4B5563]">
                        {item.minStock} {item.unit}
                      </td>
                      <td className={`py-3.5 px-4 whitespace-nowrap ${statusClass}`}>
                        {statusText}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#111827]">
                        {item.unitPrice ? formatRupiah(item.unitPrice) : '-'}
                      </td>
                      <td className="py-3.5 px-4 text-[#4B5563]">
                        <p>{item.supplier || '-'}</p>
                        {item.updatedDate && (
                          <p className="text-[11.5px] text-[#6B7280] tabular-nums">
                            Update: {formatShortDate(item.updatedDate)}
                          </p>
                        )}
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
                            onClick={() => onDeleteIngredient(item.id)}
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

      {/* Modal Tambah / Ubah Bahan */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bahan-modal-title"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
              <h2 id="bahan-modal-title" className="font-display text-[16px] font-semibold text-[#111827]">
                {editingItem ? 'Ubah Data Bahan' : 'Tambah Bahan Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal bahan"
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
                  <label htmlFor="bh-name" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Nama Bahan <span className="text-[#BE123C]">*</span>
                  </label>
                  <input
                    id="bh-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Beras Pandan Wangi"
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="bh-cat" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Kategori
                  </label>
                  <select
                    id="bh-cat"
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
                  <label htmlFor="bh-unit" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Satuan <span className="text-[#BE123C]">*</span>
                  </label>
                  <input
                    id="bh-unit"
                    list="bh-unit-options"
                    required
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="kg, liter, pcs..."
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
                  />
                  <datalist id="bh-unit-options">
                    {configuredUnits.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="bh-stock" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Stok Saat Ini
                  </label>
                  <input
                    id="bh-stock"
                    type="number"
                    min={0}
                    step="any"
                    value={stockInput}
                    onChange={(e) => setStockInput(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[13.5px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="bh-min" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Batas Stok Minimum
                  </label>
                  <input
                    id="bh-min"
                    type="number"
                    min={0}
                    step="any"
                    value={minStockInput}
                    onChange={(e) => setMinStockInput(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[13.5px] focus:border-[#0F5132] focus:outline-none"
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
                  {editingItem ? 'Simpan Perubahan' : 'Simpan Bahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
