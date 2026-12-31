import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Category, GlobalSettings, MenuItem, RouteKey } from '../types';

interface PengaturanMenuPageProps {
  categories: Category[];
  menuItems: MenuItem[];
  settings: GlobalSettings;
  onSaveCategory: (category: Category, isNew: boolean) => void;
  onDeleteCategory: (categoryId: string) => void;
  onToggleCategory: (categoryId: string) => void;
  onMoveCategory: (categoryId: string, direction: 'up' | 'down') => void;
  onUpdateSettings: (patch: Partial<GlobalSettings>) => void;
  onNavigate: (route: RouteKey) => void;
}

export function PengaturanMenuPage({
  categories,
  menuItems,
  settings,
  onSaveCategory,
  onDeleteCategory,
  onToggleCategory,
  onMoveCategory,
  onUpdateSettings,
  onNavigate,
}: PengaturanMenuPageProps) {
  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState('');

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setActive(true);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description);
    setActive(cat.active);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Nama kategori wajib diisi.');
      return;
    }
    setFormError('');
    const saved: Category = {
      id: editing ? editing.id : `cat-${Date.now()}`,
      name: name.trim(),
      description: description.trim(),
      active,
      sortOrder: editing ? editing.sortOrder : sortedCategories.length + 1,
    };
    onSaveCategory(saved, !editing);
    setModalOpen(false);
  };

  const countItems = (catId: string) => menuItems.filter((m) => m.categoryId === catId).length;

  return (
    <div className="max-w-5xl space-y-6">
      {/* Category Management Section */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Kategori Menu Makanan
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-0.5">
              Kategori yang diatur di sini otomatis digunakan pada halaman Menu Makanan dan Point of Sale.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('menu-makanan')}
              className="px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] whitespace-nowrap cursor-pointer"
            >
              Lihat Menu Makanan
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Kategori</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                <th className="py-3 px-5 w-24">Urutan</th>
                <th className="py-3 px-4">Nama Kategori</th>
                <th className="py-3 px-4">Deskripsi</th>
                <th className="py-3 px-4 text-right">Jumlah Menu</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
              {sortedCategories.map((cat, idx) => {
                const usedCount = countItems(cat.id);
                return (
                  <tr key={cat.id} className="hover:bg-[#F8F9FA]">
                    <td className="py-3.5 px-5">
                      <div className="inline-flex items-center gap-1">
                        <span className="font-mono tabular-nums text-[#4B5563] w-5">
                          {idx + 1}
                        </span>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveCategory(cat.id, 'up')}
                          aria-label={`Naikkan urutan ${cat.name}`}
                          className="p-1 rounded hover:bg-[#E4E7EC] text-[#4B5563] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sortedCategories.length - 1}
                          onClick={() => onMoveCategory(cat.id, 'down')}
                          aria-label={`Turunkan urutan ${cat.name}`}
                          className="p-1 rounded hover:bg-[#E4E7EC] text-[#4B5563] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#111827]">{cat.name}</td>
                    <td className="py-3.5 px-4 text-[#6B7280] max-w-[260px] truncate">
                      {cat.description || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#111827]">
                      {usedCount}
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => onToggleCategory(cat.id)}
                        className={`text-[13px] font-medium cursor-pointer hover:underline ${
                          cat.active ? 'text-[#15803D]' : 'text-[#6B7280]'
                        }`}
                      >
                        {cat.active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(cat)}
                          aria-label={`Ubah kategori ${cat.name}`}
                          className="p-1.5 rounded-md text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827] cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCategory(cat.id)}
                          aria-label={`Hapus kategori ${cat.name}`}
                          title={
                            usedCount > 0
                              ? 'Pindahkan menu dari kategori ini terlebih dahulu'
                              : 'Hapus kategori'
                          }
                          className="p-1.5 rounded-md text-[#6B7280] hover:bg-[#FFF1F2] hover:text-[#BE123C] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Preferensi Tampilan Menu */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-[#E4E7EC] pb-3.5">
          <h2 className="font-display text-[16px] font-semibold text-[#111827]">
            Preferensi Tampilan Menu
          </h2>
          <p className="text-[13px] text-[#6B7280] mt-0.5">
            Atur cara daftar menu ditampilkan di halaman Point of Sale dan Menu Makanan.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="pm-sort" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Urutan Bawaan Menu
            </label>
            <select
              id="pm-sort"
              value={settings.defaultMenuSort}
              onChange={(e) =>
                onUpdateSettings({
                  defaultMenuSort: e.target.value as GlobalSettings['defaultMenuSort'],
                })
              }
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="name">Berdasarkan Nama (A–Z)</option>
              <option value="price_asc">Harga Terendah ke Tertinggi</option>
              <option value="price_desc">Harga Tertinggi ke Terendah</option>
            </select>
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={settings.showPhotosInMenu}
              onChange={(e) => onUpdateSettings({ showPhotosInMenu: e.target.checked })}
              className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
            />
            <span>
              <span className="block text-[13.5px] font-medium text-[#111827]">
                Tampilkan foto pada kartu menu
              </span>
              <span className="block text-[12.5px] text-[#6B7280]">
                Nonaktifkan jika ingin tampilan menu yang lebih ringkas dan padat.
              </span>
            </span>
          </label>
        </div>
      </section>

      {/* Modal Tambah / Ubah Kategori */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Ubah Kategori' : 'Tambah Kategori'}
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            noValidate
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
              <h2 className="font-display text-[16px] font-semibold text-[#111827]">
                {editing ? 'Ubah Kategori Menu' : 'Tambah Kategori Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal"
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[13px] font-medium text-[#BE123C]"
                >
                  {formError}
                </div>
              )}
              <div>
                <label htmlFor="cat-name" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Nama Kategori <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  id="cat-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Paket Hemat"
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="cat-desc" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Deskripsi
                </label>
                <textarea
                  id="cat-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Penjelasan singkat kategori menu..."
                  className="w-full p-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
                />
                <span className="text-[13.5px] font-medium text-[#111827]">Kategori aktif</span>
              </label>
            </div>
            <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium cursor-pointer"
              >
                {editing ? 'Simpan Perubahan' : 'Simpan Kategori'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
