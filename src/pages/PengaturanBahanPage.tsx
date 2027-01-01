import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { INITIAL_SETTINGS } from '../data/mockData';
import type { GlobalSettings, RouteKey } from '../types';

interface PengaturanBahanPageProps {
  settings: GlobalSettings;
  onSaveSettings: (next: GlobalSettings) => void;
  onNavigate?: (route: RouteKey) => void;
}

export function PengaturanBahanPage({
  settings,
  onSaveSettings,
  onNavigate,
}: PengaturanBahanPageProps) {
  const [draft, setDraft] = useState<GlobalSettings>(settings);
  const [newCategory, setNewCategory] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [listError, setListError] = useState('');

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const categories =
    draft.ingredientCategories?.length > 0
      ? draft.ingredientCategories
      : INITIAL_SETTINGS.ingredientCategories;
  const units =
    draft.ingredientUnits?.length > 0 ? draft.ingredientUnits : INITIAL_SETTINGS.ingredientUnits;

  const update = <K extends keyof GlobalSettings>(key: K, value: GlobalSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleAddCategory = () => {
    const clean = newCategory.trim();
    if (!clean) return;
    if (categories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setListError(`Kategori "${clean}" sudah ada di daftar.`);
      return;
    }
    setListError('');
    update('ingredientCategories', [...categories, clean]);
    setNewCategory('');
  };

  const handleRemoveCategory = (target: string) => {
    if (categories.length <= 1) {
      setListError('Minimal harus tersedia satu kategori bahan.');
      return;
    }
    setListError('');
    const nextList = categories.filter((c) => c !== target);
    setDraft((prev) => ({
      ...prev,
      ingredientCategories: nextList,
      defaultIngredientCategory:
        prev.defaultIngredientCategory === target ? nextList[0] : prev.defaultIngredientCategory,
    }));
  };

  const handleAddUnit = () => {
    const clean = newUnit.trim();
    if (!clean) return;
    if (units.some((u) => u.toLowerCase() === clean.toLowerCase())) {
      setListError(`Satuan "${clean}" sudah ada di daftar.`);
      return;
    }
    setListError('');
    update('ingredientUnits', [...units, clean]);
    setNewUnit('');
  };

  const handleRemoveUnit = (target: string) => {
    if (units.length <= 1) {
      setListError('Minimal harus tersedia satu satuan bahan.');
      return;
    }
    setListError('');
    const nextList = units.filter((u) => u !== target);
    setDraft((prev) => ({
      ...prev,
      ingredientUnits: nextList,
      defaultIngredientUnit:
        prev.defaultIngredientUnit === target ? nextList[0] : prev.defaultIngredientUnit,
    }));
  };

  const handleResetLists = () => {
    setListError('');
    setDraft((prev) => ({
      ...prev,
      ingredientCategories: [...INITIAL_SETTINGS.ingredientCategories],
      ingredientUnits: [...INITIAL_SETTINGS.ingredientUnits],
      defaultIngredientCategory: INITIAL_SETTINGS.defaultIngredientCategory,
      defaultIngredientUnit: INITIAL_SETTINGS.defaultIngredientUnit,
    }));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const safeMinStock = Math.max(0, Number(draft.defaultIngredientMinStock) || 0);
    const safeStep = Math.max(0.1, Number(draft.ingredientStockStep) || 1);
    onSaveSettings({
      ...draft,
      ingredientCategories: categories,
      ingredientUnits: units,
      defaultIngredientCategory: categories.includes(draft.defaultIngredientCategory)
        ? draft.defaultIngredientCategory
        : categories[0],
      defaultIngredientUnit: units.includes(draft.defaultIngredientUnit)
        ? draft.defaultIngredientUnit
        : units[0],
      defaultIngredientMinStock: safeMinStock,
      ingredientStockStep: Number(safeStep.toFixed(2)),
    });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-4xl space-y-6">
      {/* Kategori & Satuan Bahan */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-5">
        <div className="border-b border-[#E4E7EC] pb-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Kategori &amp; Satuan Bahan Baku
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-0.5">
              Daftar kategori dan satuan ini digunakan langsung pada formulir serta filter halaman Bahan.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('lain-bahan')}
                className="px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] whitespace-nowrap cursor-pointer"
              >
                Lihat Halaman Bahan
              </button>
            )}
            <button
              type="button"
              onClick={handleResetLists}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Bawaan</span>
            </button>
          </div>
        </div>

        {listError && (
          <p
            role="alert"
            className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[13px] font-medium text-[#BE123C]"
          >
            {listError}
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Daftar Kategori Bahan */}
          <div className="space-y-3">
            <label htmlFor="bh-cfg-new-cat" className="block text-[13px] font-semibold text-[#111827]">
              Daftar Kategori Bahan
            </label>
            <div className="flex gap-2">
              <input
                id="bh-cfg-new-cat"
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCategory();
                  }
                }}
                placeholder="Tambah kategori baru..."
                className="flex-1 h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddCategory}
                className="h-10 px-3.5 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#111827] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah</span>
              </button>
            </div>
            <div className="border border-[#E4E7EC] rounded-lg divide-y divide-[#F2F4F7]">
              {categories.map((cat) => (
                <div
                  key={cat}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[13.5px]"
                >
                  <span className="text-[#111827] font-medium truncate">{cat}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveCategory(cat)}
                    disabled={categories.length <= 1}
                    aria-label={`Hapus kategori ${cat}`}
                    className="p-1 rounded text-[#6B7280] hover:bg-[#FFF1F2] hover:text-[#BE123C] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Daftar Satuan Bahan */}
          <div className="space-y-3">
            <label htmlFor="bh-cfg-new-unit" className="block text-[13px] font-semibold text-[#111827]">
              Daftar Satuan Bahan
            </label>
            <div className="flex gap-2">
              <input
                id="bh-cfg-new-unit"
                type="text"
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddUnit();
                  }
                }}
                placeholder="Tambah satuan (contoh: botol)..."
                className="flex-1 h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddUnit}
                className="h-10 px-3.5 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#111827] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah</span>
              </button>
            </div>
            <div className="border border-[#E4E7EC] rounded-lg divide-y divide-[#F2F4F7]">
              {units.map((u) => (
                <div
                  key={u}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[13.5px]"
                >
                  <span className="text-[#111827] font-mono">{u}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveUnit(u)}
                    disabled={units.length <= 1}
                    aria-label={`Hapus satuan ${u}`}
                    className="p-1 rounded text-[#6B7280] hover:bg-[#FFF1F2] hover:text-[#BE123C] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Nilai Bawaan & Kontrol Stok */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-[#E4E7EC] pb-3.5">
          <h2 className="font-display text-[16px] font-semibold text-[#111827]">
            Nilai Bawaan &amp; Kontrol Stok
          </h2>
          <p className="text-[13px] text-[#6B7280] mt-0.5">
            Atur nilai awal ketika menambah data bahan baru dan perilaku penyesuaian stok cepat.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="bh-cfg-def-cat" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Kategori Bawaan
            </label>
            <select
              id="bh-cfg-def-cat"
              value={categories.includes(draft.defaultIngredientCategory) ? draft.defaultIngredientCategory : categories[0]}
              onChange={(e) => update('defaultIngredientCategory', e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="bh-cfg-def-unit" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Satuan Bawaan
            </label>
            <select
              id="bh-cfg-def-unit"
              value={units.includes(draft.defaultIngredientUnit) ? draft.defaultIngredientUnit : units[0]}
              onChange={(e) => update('defaultIngredientUnit', e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              {units.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="bh-cfg-min-stock" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Stok Minimum Bawaan
            </label>
            <input
              id="bh-cfg-min-stock"
              type="number"
              min={0}
              step="any"
              value={draft.defaultIngredientMinStock}
              onChange={(e) => update('defaultIngredientMinStock', Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="bh-cfg-step" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Interval Tombol - / +
            </label>
            <input
              id="bh-cfg-step"
              type="number"
              min={0.1}
              step="any"
              value={draft.ingredientStockStep}
              onChange={(e) => update('ingredientStockStep', Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
        </div>

        <div className="pt-2">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.showIngredientLowStockAlert}
              onChange={(e) => update('showIngredientLowStockAlert', e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
            />
            <span>
              <span className="block text-[13.5px] font-medium text-[#111827]">
                Tampilkan ringkasan peringatan stok menipis pada halaman Bahan
              </span>
              <span className="block text-[12.5px] text-[#6B7280]">
                Menampilkan informasi pengingat otomatis apabila ada bahan yang mencapai batas stok minimum atau habis.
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
          Simpan Pengaturan Bahan
        </button>
      </div>
    </form>
  );
}
