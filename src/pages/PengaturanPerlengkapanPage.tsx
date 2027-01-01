import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { INITIAL_SETTINGS } from '../data/mockData';
import type { EquipmentPriority, EquipmentStatus, GlobalSettings, RouteKey } from '../types';

interface PengaturanPerlengkapanPageProps {
  settings: GlobalSettings;
  onSaveSettings: (next: GlobalSettings) => void;
  onNavigate?: (route: RouteKey) => void;
}

const PRIORITIES: EquipmentPriority[] = ['Tinggi', 'Sedang', 'Rendah'];
const STATUSES: EquipmentStatus[] = ['Perlu Dibeli', 'Dipesan', 'Tersedia'];

export function PengaturanPerlengkapanPage({
  settings,
  onSaveSettings,
  onNavigate,
}: PengaturanPerlengkapanPageProps) {
  const [draft, setDraft] = useState<GlobalSettings>(settings);
  const [newCategory, setNewCategory] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [listError, setListError] = useState('');

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const categories =
    draft.equipmentCategories?.length > 0
      ? draft.equipmentCategories
      : INITIAL_SETTINGS.equipmentCategories;
  const units =
    draft.equipmentUnits?.length > 0 ? draft.equipmentUnits : INITIAL_SETTINGS.equipmentUnits;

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
    update('equipmentCategories', [...categories, clean]);
    setNewCategory('');
  };

  const handleRemoveCategory = (target: string) => {
    if (categories.length <= 1) {
      setListError('Minimal harus tersedia satu kategori perlengkapan.');
      return;
    }
    setListError('');
    const nextList = categories.filter((c) => c !== target);
    setDraft((prev) => ({
      ...prev,
      equipmentCategories: nextList,
      defaultEquipmentCategory:
        prev.defaultEquipmentCategory === target ? nextList[0] : prev.defaultEquipmentCategory,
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
    update('equipmentUnits', [...units, clean]);
    setNewUnit('');
  };

  const handleRemoveUnit = (target: string) => {
    if (units.length <= 1) {
      setListError('Minimal harus tersedia satu satuan perlengkapan.');
      return;
    }
    setListError('');
    const nextList = units.filter((u) => u !== target);
    setDraft((prev) => ({
      ...prev,
      equipmentUnits: nextList,
      defaultEquipmentUnit:
        prev.defaultEquipmentUnit === target ? nextList[0] : prev.defaultEquipmentUnit,
    }));
  };

  const handleResetLists = () => {
    setListError('');
    setDraft((prev) => ({
      ...prev,
      equipmentCategories: [...INITIAL_SETTINGS.equipmentCategories],
      equipmentUnits: [...INITIAL_SETTINGS.equipmentUnits],
      defaultEquipmentCategory: INITIAL_SETTINGS.defaultEquipmentCategory,
      defaultEquipmentUnit: INITIAL_SETTINGS.defaultEquipmentUnit,
    }));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...draft,
      equipmentCategories: categories,
      equipmentUnits: units,
      defaultEquipmentCategory: categories.includes(draft.defaultEquipmentCategory)
        ? draft.defaultEquipmentCategory
        : categories[0],
      defaultEquipmentUnit: units.includes(draft.defaultEquipmentUnit)
        ? draft.defaultEquipmentUnit
        : units[0],
    });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-4xl space-y-6">
      {/* Kategori & Satuan Perlengkapan */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-5">
        <div className="border-b border-[#E4E7EC] pb-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Kategori &amp; Satuan Perlengkapan
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-0.5">
              Daftar kategori dan satuan ini digunakan pada halaman List Kebutuhan Perlengkapan.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('lain-perlengkapan')}
                className="px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] whitespace-nowrap cursor-pointer"
              >
                Lihat List Perlengkapan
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
          {/* Daftar Kategori Perlengkapan */}
          <div className="space-y-3">
            <label htmlFor="eqp-cfg-new-cat" className="block text-[13px] font-semibold text-[#111827]">
              Daftar Kategori Perlengkapan
            </label>
            <div className="flex gap-2">
              <input
                id="eqp-cfg-new-cat"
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

          {/* Daftar Satuan Perlengkapan */}
          <div className="space-y-3">
            <label htmlFor="eqp-cfg-new-unit" className="block text-[13px] font-semibold text-[#111827]">
              Daftar Satuan Perlengkapan
            </label>
            <div className="flex gap-2">
              <input
                id="eqp-cfg-new-unit"
                type="text"
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddUnit();
                  }
                }}
                placeholder="Tambah satuan (contoh: rim)..."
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

      {/* Nilai Bawaan & Aturan Pengadaan */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-[#E4E7EC] pb-3.5">
          <h2 className="font-display text-[16px] font-semibold text-[#111827]">
            Nilai Bawaan &amp; Aturan Pengadaan
          </h2>
          <p className="text-[13px] text-[#6B7280] mt-0.5">
            Atur pilihan awal dan validasi formulir saat menambahkan daftar kebutuhan perlengkapan baru.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="eqp-cfg-def-cat" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Kategori Bawaan
            </label>
            <select
              id="eqp-cfg-def-cat"
              value={categories.includes(draft.defaultEquipmentCategory) ? draft.defaultEquipmentCategory : categories[0]}
              onChange={(e) => update('defaultEquipmentCategory', e.target.value)}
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
            <label htmlFor="eqp-cfg-def-unit" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Satuan Bawaan
            </label>
            <select
              id="eqp-cfg-def-unit"
              value={units.includes(draft.defaultEquipmentUnit) ? draft.defaultEquipmentUnit : units[0]}
              onChange={(e) => update('defaultEquipmentUnit', e.target.value)}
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
            <label htmlFor="eqp-cfg-def-prio" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Prioritas Bawaan
            </label>
            <select
              id="eqp-cfg-def-prio"
              value={draft.defaultEquipmentPriority}
              onChange={(e) => update('defaultEquipmentPriority', e.target.value as EquipmentPriority)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="eqp-cfg-def-status" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Status Bawaan
            </label>
            <select
              id="eqp-cfg-def-status"
              value={draft.defaultEquipmentStatus}
              onChange={(e) => update('defaultEquipmentStatus', e.target.value as EquipmentStatus)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-3.5 pt-2">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.requireEquipmentEstimatedPrice}
              onChange={(e) => update('requireEquipmentEstimatedPrice', e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
            />
            <span>
              <span className="block text-[13.5px] font-medium text-[#111827]">
                Wajib isi Estimasi Harga Satuan saat menambah kebutuhan baru
              </span>
              <span className="block text-[12.5px] text-[#6B7280]">
                Memastikan seluruh rencana pengadaan perlengkapan memiliki perkiraan anggaran belanja.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.hideCompletedEquipmentByDefault}
              onChange={(e) => update('hideCompletedEquipmentByDefault', e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
            />
            <span>
              <span className="block text-[13.5px] font-medium text-[#111827]">
                Sembunyikan item berstatus Tersedia saat halaman dibuka
              </span>
              <span className="block text-[12.5px] text-[#6B7280]">
                Memfokuskan tampilan awal pada perlengkapan yang masih perlu dibeli atau sedang dipesan.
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
          Simpan Pengaturan Perlengkapan
        </button>
      </div>
    </form>
  );
}
