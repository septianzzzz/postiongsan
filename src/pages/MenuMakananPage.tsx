import { useMemo, useRef, useState } from 'react';
import { FolderOpen, Plus, Search, Settings2, Trash2, Upload, X } from 'lucide-react';
import type {
  Category,
  GlobalSettings,
  IngredientRecord,
  MenuCompositionItem,
  MenuItem,
  RouteKey,
} from '../types';
import { formatRupiah } from '../utils/format';
import { generateUniqueMenuCode } from '../utils/codeGenerator';
import { MenuImage } from '../components/MenuImage';
import { FileBrowserPickerModal } from '../components/FileBrowserPickerModal';
import { uploadImageToFileBrowser } from '../utils/filebrowserStorage';

interface CompositionDraft {
  key: string;
  ingredientId?: string;
  name: string;
  qty: string;
  unit: string;
}

interface MenuMakananPageProps {
  categories: Category[];
  menuItems: MenuItem[];
  ingredients: IngredientRecord[];
  lastMenuSeq?: number;
  settings: GlobalSettings;
  onSaveItem: (item: MenuItem, isNew: boolean) => void;
  onToggleAvailability: (itemId: string) => void;
  onDeleteItem: (itemId: string) => void;
  onNavigate: (route: RouteKey) => void;
}

export function MenuMakananPage({
  categories,
  menuItems,
  ingredients,
  lastMenuSeq = 0,
  settings,
  onSaveItem,
  onToggleAvailability,
  onDeleteItem,
  onNavigate,
}: MenuMakananPageProps) {
  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );
  const categoryMap = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.name])),
    [categories],
  );
  const sortedIngredients = useMemo(
    () => [...ingredients].sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [ingredients],
  );
  const availableUnits = useMemo(() => {
    const raw = Array.isArray(settings.ingredientUnits) ? settings.ingredientUnits : [];
    return Array.from(new Set(raw.map((u) => u.trim()).filter(Boolean)));
  }, [settings.ingredientUnits]);

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'soldout'>('all');
  const [search, setSearch] = useState('');

  // Detail modal state
  const [detailItem, setDetailItem] = useState<MenuItem | null>(null);

  // Add/Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [categoryId, setCategoryId] = useState(sortedCategories[0]?.id || '');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [compositions, setCompositions] = useState<CompositionDraft[]>([]);
  const [activeCompKey, setActiveCompKey] = useState<string | null>(null);
  const [available, setAvailable] = useState(true);
  const [formError, setFormError] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [fbPickerOpen, setFbPickerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const compKeyCounterRef = useRef(0);

  const createEmptyCompositionRow = (): CompositionDraft => {
    compKeyCounterRef.current += 1;
    return {
      key: `comp-${compKeyCounterRef.current}`,
      name: '',
      qty: '',
      unit: '',
    };
  };

  const handleAddCompositionRow = () => {
    const nextRow = createEmptyCompositionRow();
    setCompositions((prev) => [...prev, nextRow]);
    setActiveCompKey(nextRow.key);
  };

  const handleRemoveCompositionRow = (key: string) => {
    setCompositions((prev) => prev.filter((row) => row.key !== key));
    setActiveCompKey((prev) => (prev === key ? null : prev));
  };

  const handleUpdateCompositionField = (
    key: string,
    field: 'name' | 'qty' | 'unit',
    value: string,
  ) => {
    setCompositions((prev) =>
      prev.map((row) => {
        if (row.key !== key) return row;
        if (field === 'name') {
          const exactMatch = sortedIngredients.find(
            (ing) => ing.name.trim().toLowerCase() === value.trim().toLowerCase(),
          );
          return {
            ...row,
            name: value,
            ingredientId: exactMatch?.id,
          };
        }
        return { ...row, [field]: value };
      }),
    );
    if (field === 'name') {
      setActiveCompKey(key);
    }
  };

  const handleSelectIngredient = (key: string, ingredient: IngredientRecord) => {
    setCompositions((prev) =>
      prev.map((row) =>
        row.key === key
          ? {
              ...row,
              ingredientId: ingredient.id,
              name: ingredient.name,
              unit: ingredient.unit,
            }
          : row,
      ),
    );
    setActiveCompKey(null);
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError('');
    setUploadingImage(true);
    try {
      const uploaded = await uploadImageToFileBrowser(file, 'menu', settings);
      setImageUrl(uploaded.url);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal mengunggah foto menu ke FileBrowser.',
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) return false;
      if (availabilityFilter === 'available' && !item.available) return false;
      if (availabilityFilter === 'soldout' && item.available) return false;
      if (q) {
        const hay = `${item.name} ${item.code} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [menuItems, selectedCategory, availabilityFilter, search]);

  const openCreateModal = () => {
    setEditingItem(null);
    setName('');
    setCode(generateUniqueMenuCode(menuItems, lastMenuSeq));
    setCategoryId(sortedCategories[0]?.id || '');
    setPrice('');
    setDescription('');
    setImageUrl('');
    setCompositions([]);
    setActiveCompKey(null);
    setAvailable(true);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setName(item.name);
    setCode(item.code);
    setCategoryId(item.categoryId);
    setPrice(String(item.price));
    setDescription(item.description);
    setImageUrl(item.imageUrl || '');
    setCompositions(
      Array.isArray(item.compositions)
        ? item.compositions.map((c) => {
            compKeyCounterRef.current += 1;
            return {
              key: `comp-${compKeyCounterRef.current}`,
              ingredientId: c.ingredientId,
              name: c.name,
              qty: String(c.qty),
              unit: c.unit,
            };
          })
        : [],
    );
    setActiveCompKey(null);
    setAvailable(item.available);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Nama menu wajib diisi.');
      return;
    }
    if (!categoryId) {
      setFormError('Pilih kategori menu terlebih dahulu.');
      return;
    }
    const numericPrice = Number(price);
    if (!price.trim() || Number.isNaN(numericPrice) || numericPrice < 0) {
      setFormError('Harga menu harus berupa angka 0 atau lebih.');
      return;
    }
    const trimmedUrl = imageUrl.trim();
    if (
      trimmedUrl &&
      !/^https?:\/\/.+/i.test(trimmedUrl) &&
      !trimmedUrl.startsWith('/api/storage/file?')
    ) {
      setFormError('URL foto menu harus diawali http://, https://, atau hasil unggahan FileBrowser.');
      return;
    }

    const parsedCompositions: MenuCompositionItem[] = [];
    for (const row of compositions) {
      const rowName = row.name.trim();
      const rowQty = row.qty.trim();
      const rowUnit = row.unit.trim();
      if (!rowName && !rowQty && !rowUnit) continue;
      if (!rowName) {
        setFormError('Lengkapi nama bahan pada baris komposisi.');
        return;
      }
      const numericQty = Number(rowQty);
      if (!rowQty || Number.isNaN(numericQty) || numericQty <= 0) {
        setFormError(`Jumlah bahan "${rowName}" harus berupa angka lebih dari 0.`);
        return;
      }
      if (!rowUnit) {
        setFormError(`Satuan bahan "${rowName}" wajib diisi.`);
        return;
      }
      parsedCompositions.push({
        ingredientId: row.ingredientId,
        name: rowName.slice(0, 120),
        qty: numericQty,
        unit: rowUnit.slice(0, 30),
      });
    }

    setFormError('');
    const saved: MenuItem = {
      id: editingItem ? editingItem.id : `menu-${Date.now()}`,
      code: editingItem ? editingItem.code : generateUniqueMenuCode(menuItems, lastMenuSeq),
      name: name.trim(),
      categoryId,
      price: Math.max(0, numericPrice),
      description: description.trim(),
      imageUrl: trimmedUrl || undefined,
      compositions: parsedCompositions.slice(0, 50),
      available,
    };
    onSaveItem(saved, !editingItem);
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Top Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari menu makanan atau kode..."
              className="w-full h-10 pl-10 pr-4 rounded-lg bg-white border border-[#E4E7EC] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter ketersediaan"
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value as 'all' | 'available' | 'soldout')}
            className="h-10 px-3 rounded-lg bg-white border border-[#E4E7EC] text-[13.5px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
          >
            <option value="all">Semua Ketersediaan</option>
            <option value="available">Tersedia</option>
            <option value="soldout">Habis</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('pengaturan-menu')}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] whitespace-nowrap cursor-pointer"
          >
            <Settings2 className="w-4 h-4" />
            <span>Atur Kategori</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Menu</span>
          </button>
        </div>
      </div>

      {/* Category Filter Tabs (Synced from Pengaturan > Pengaturan Menu Makanan) */}
      <div
        role="tablist"
        aria-label="Kategori menu makanan"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedCategory === 'all'}
          onClick={() => setSelectedCategory('all')}
          className={`px-3.5 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-[#0F5132] text-white'
              : 'bg-white border border-[#E4E7EC] text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827]'
          }`}
        >
          Semua ({menuItems.length})
        </button>
        {sortedCategories.map((cat) => {
          const count = menuItems.filter((m) => m.categoryId === cat.id).length;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3.5 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-[#0F5132] text-white'
                  : 'bg-white border border-[#E4E7EC] text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827]'
              }`}
            >
              {cat.name} ({count}){!cat.active ? ' · Nonaktif' : ''}
            </button>
          );
        })}
      </div>

      {/* Menu Table (Tanpa Foto Produk) */}
      {filteredItems.length === 0 ? (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-12 text-center">
          <p className="text-[15px] font-medium text-[#111827]">Belum ada menu pada filter ini</p>
          <p className="text-[13.5px] text-[#6B7280] mt-1">
            Tambahkan menu baru atau ubah kategori yang dipilih.
          </p>
        </div>
      ) : (
        <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[740px]">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                  <th className="py-3 px-5">Kode</th>
                  <th className="py-3 px-4">Nama Menu</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4 text-right">Harga</th>
                  <th className="py-3 px-4">Ketersediaan</th>
                  <th className="py-3 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F8F9FA]">
                    <td className="py-3.5 px-5 font-mono tabular-nums text-[#6B7280]">{item.code}</td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#111827]">{item.name}</p>
                      {item.description && (
                        <p className="text-[12px] text-[#6B7280] truncate max-w-[300px]">
                          {item.description}
                        </p>
                      )}
                      {item.compositions && item.compositions.length > 0 && (
                        <p className="text-[12px] text-[#6B7280] mt-0.5">
                          Komposisi: {item.compositions.length} bahan
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-[#4B5563]">
                      {categoryMap[item.categoryId] || 'Tanpa Kategori'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-[#111827]">
                      {formatRupiah(item.price)}
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => onToggleAvailability(item.id)}
                        className={`text-[13px] font-medium cursor-pointer hover:underline ${
                          item.available ? 'text-[#15803D]' : 'text-[#BE123C]'
                        }`}
                      >
                        {item.available ? 'Tersedia' : 'Habis'}
                      </button>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setDetailItem(item)}
                          className="text-[13px] font-medium text-[#0F5132] hover:underline cursor-pointer"
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="text-[13px] font-medium text-[#4B5563] hover:text-[#111827] hover:underline cursor-pointer"
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (detailItem?.id === item.id) setDetailItem(null);
                            onDeleteItem(item.id);
                          }}
                          className="text-[13px] font-medium text-[#BE123C] hover:underline cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal Detail Produk (dengan Foto Produk) */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Detail ${detailItem.name}`}
          onClick={() => setDetailItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] flex flex-col bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-3 bg-[#F8F9FA] shrink-0">
              <h2 className="font-display text-[15.5px] font-semibold text-[#111827]">
                Detail Menu Makanan
              </h2>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                aria-label="Tutup detail menu"
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#E4E7EC] hover:text-[#111827] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              <div className="aspect-[16/10] w-full bg-[#F2F4F7] border-b border-[#E4E7EC]">
                <MenuImage
                  src={detailItem.imageUrl}
                  alt={detailItem.name}
                  categoryLabel={categoryMap[detailItem.categoryId] || 'Tanpa Kategori'}
                  className="w-full h-full"
                />
              </div>

              <div className="p-5 space-y-4">
                <div>
                  <p className="text-[12px] text-[#6B7280]">
                    {categoryMap[detailItem.categoryId] || 'Tanpa Kategori'} ·{' '}
                    <span className="font-mono tabular-nums">{detailItem.code}</span>
                  </p>
                  <h3 className="font-display text-[18px] font-semibold text-[#111827] mt-1 leading-snug">
                    {detailItem.name}
                  </h3>
                </div>

                <dl className="grid grid-cols-2 gap-3 pt-3 border-t border-[#F2F4F7] text-[13.5px]">
                  <div>
                    <dt className="text-[12px] text-[#6B7280]">Harga</dt>
                    <dd className="font-mono text-[15px] font-semibold tabular-nums text-[#0F5132] mt-0.5">
                      {formatRupiah(detailItem.price)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[#6B7280]">Ketersediaan</dt>
                    <dd
                      className={`font-medium mt-0.5 ${
                        detailItem.available ? 'text-[#15803D]' : 'text-[#BE123C]'
                      }`}
                    >
                      {detailItem.available ? 'Tersedia' : 'Habis'}
                    </dd>
                  </div>
                </dl>

                <div className="pt-3 border-t border-[#F2F4F7]">
                  <p className="text-[12px] text-[#6B7280] mb-1">Deskripsi</p>
                  <p className="text-[13.5px] text-[#374151] leading-relaxed">
                    {detailItem.description || 'Belum ada deskripsi untuk menu ini.'}
                  </p>
                </div>

                {detailItem.compositions && detailItem.compositions.length > 0 && (
                  <div className="pt-3 border-t border-[#F2F4F7]">
                    <p className="text-[12px] text-[#6B7280] mb-2">Komposisi Bahan</p>
                    <ul className="divide-y divide-[#F2F4F7] border border-[#E4E7EC] rounded-lg px-3">
                      {detailItem.compositions.map((comp, idx) => (
                        <li
                          key={`${comp.ingredientId || comp.name}-${idx}`}
                          className="py-2 flex items-center justify-between gap-3 text-[13px]"
                        >
                          <span className="text-[#111827] font-medium min-w-0 truncate">
                            {comp.name}
                          </span>
                          <span className="font-mono tabular-nums text-[#374151] shrink-0">
                            {comp.qty} {comp.unit}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const target = detailItem;
                  setDetailItem(null);
                  openEditModal(target);
                }}
                className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] cursor-pointer"
              >
                Ubah Menu
              </button>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Ubah Menu */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingItem ? 'Ubah Menu Makanan' : 'Tambah Menu Makanan'}
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            noValidate
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
              <h2 className="font-display text-[16px] font-semibold text-[#111827]">
                {editingItem ? 'Ubah Menu Makanan' : 'Tambah Menu Makanan'}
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
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {formError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[13px] font-medium text-[#BE123C]"
                >
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="mm-name" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Nama Menu <span className="text-[#BE123C]">*</span>
                  </label>
                  <input
                    id="mm-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Soto Ayam Lamongan"
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="mm-code" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Kode Menu <span className="text-[11px] font-normal text-[#6B7280]">(Otomatis)</span>
                  </label>
                  <input
                    id="mm-code"
                    type="text"
                    value={code}
                    readOnly
                    aria-readonly="true"
                    title="Kode dibuat otomatis oleh sistem dan tidak dapat diubah"
                    className="w-full h-10 px-3 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] text-[#6B7280] font-mono text-[13.5px] cursor-not-allowed select-all focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="mm-cat" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Kategori <span className="text-[#BE123C]">*</span>
                  </label>
                  <select
                    id="mm-cat"
                    required
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
                  >
                    {sortedCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="mm-price" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Harga (Rp) <span className="text-[#BE123C]">*</span>
                  </label>
                  <input
                    id="mm-price"
                    type="number"
                    required
                    min={0}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="35000"
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mm-desc" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Deskripsi Singkat
                </label>
                <textarea
                  id="mm-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Penjelasan singkat hidangan..."
                  className="w-full p-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              {/* Komposisi Bahan */}
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[13px] font-medium text-[#374151]">Komposisi</p>
                    <p className="text-[12px] text-[#6B7280]">
                      Ketik nama bahan lalu pilih dari daftar bahan yang muncul di bawah kolom.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCompositionRow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[12.5px] font-medium text-[#0F5132] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Bahan</span>
                  </button>
                </div>

                <datalist id="mm-ingredient-units">
                  {availableUnits.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>

                {compositions.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#D0D5DD] bg-[#F8F9FA] px-4 py-3 text-[12.5px] text-[#6B7280]">
                    Belum ada komposisi bahan untuk menu ini.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {compositions.map((row) => {
                      const queryText = row.name.trim().toLowerCase();
                      const isListOpen = activeCompKey === row.key && queryText.length > 0;
                      const matches = isListOpen
                        ? sortedIngredients
                            .filter((ing) => ing.name.toLowerCase().includes(queryText))
                            .slice(0, 50)
                        : [];

                      return (
                        <div
                          key={row.key}
                          className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FA]/70 p-3 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_104px_112px_auto] gap-2.5 items-start"
                        >
                          <div className="min-w-0">
                            <label
                              htmlFor={`${row.key}-name`}
                              className="block text-[12px] font-medium text-[#4B5563] mb-1"
                            >
                              Nama Bahan
                            </label>
                            <input
                              id={`${row.key}-name`}
                              type="text"
                              autoComplete="off"
                              value={row.name}
                              onFocus={() => setActiveCompKey(row.key)}
                              onBlur={() => {
                                setActiveCompKey((prev) => (prev === row.key ? null : prev));
                              }}
                              onChange={(e) =>
                                handleUpdateCompositionField(row.key, 'name', e.target.value)
                              }
                              placeholder="Ketik nama bahan..."
                              aria-autocomplete="list"
                              aria-expanded={isListOpen}
                              className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                            />
                            {isListOpen && (
                              <div
                                role="listbox"
                                aria-label="Daftar bahan"
                                className="mt-1 max-h-44 overflow-y-auto bg-white border border-[#D0D5DD] rounded-lg divide-y divide-[#F2F4F7]"
                              >
                                {sortedIngredients.length === 0 ? (
                                  <p className="px-3 py-2 text-[12.5px] text-[#6B7280]">
                                    Belum ada data bahan. Tambahkan di menu Lain-lain &gt; Bahan.
                                  </p>
                                ) : matches.length === 0 ? (
                                  <p className="px-3 py-2 text-[12.5px] text-[#6B7280]">
                                    Bahan tidak ditemukan di data bahan.
                                  </p>
                                ) : (
                                  matches.map((ing) => (
                                    <button
                                      key={ing.id}
                                      type="button"
                                      role="option"
                                      aria-selected={row.ingredientId === ing.id}
                                      onMouseDown={(e) => {
                                        e.preventDefault();
                                        handleSelectIngredient(row.key, ing);
                                      }}
                                      className="w-full text-left px-3 py-2 hover:bg-[#F2F4F7] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                                    >
                                      <span className="text-[13px] font-medium text-[#111827] truncate">
                                        {ing.name}
                                      </span>
                                      <span className="text-[11.5px] text-[#6B7280] font-mono tabular-nums shrink-0">
                                        {ing.category} · {ing.stock} {ing.unit}
                                      </span>
                                    </button>
                                  ))
                                )}
                              </div>
                            )}
                          </div>

                          <div>
                            <label
                              htmlFor={`${row.key}-qty`}
                              className="block text-[12px] font-medium text-[#4B5563] mb-1"
                            >
                              Jumlah
                            </label>
                            <input
                              id={`${row.key}-qty`}
                              type="number"
                              min={0}
                              step="any"
                              value={row.qty}
                              onChange={(e) =>
                                handleUpdateCompositionField(row.key, 'qty', e.target.value)
                              }
                              placeholder="0"
                              className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white font-mono tabular-nums text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`${row.key}-unit`}
                              className="block text-[12px] font-medium text-[#4B5563] mb-1"
                            >
                              Satuan
                            </label>
                            <input
                              id={`${row.key}-unit`}
                              type="text"
                              list="mm-ingredient-units"
                              value={row.unit}
                              onChange={(e) =>
                                handleUpdateCompositionField(row.key, 'unit', e.target.value)
                              }
                              placeholder="gram"
                              className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveCompositionRow(row.key)}
                            aria-label="Hapus baris bahan"
                            className="sm:mt-[22px] h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#BE123C] hover:bg-[#FFF1F2] shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="mm-img" className="block text-[13px] font-medium text-[#374151]">
                  Foto Menu (FileBrowser / URL)
                </label>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  {imageUrl.trim() && (
                    <div className="w-20 h-14 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] overflow-hidden shrink-0">
                      <MenuImage
                        src={imageUrl.trim()}
                        alt={name || 'Pratinjau foto menu'}
                        categoryLabel={categoryMap[categoryId] || 'Menu'}
                        className="w-full h-full"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={(e) => void handlePhotoFileChange(e)}
                      className="sr-only"
                      aria-label="Upload foto menu ke FileBrowser"
                    />
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] disabled:opacity-60 text-[12.5px] font-medium text-[#111827] cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingImage ? 'Mengunggah...' : 'Upload ke FileBrowser'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFbPickerOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[12.5px] font-medium text-[#374151] cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Pilih dari FileBrowser</span>
                    </button>
                    {imageUrl.trim() && (
                      <button
                        type="button"
                        onClick={() => setImageUrl('')}
                        aria-label="Hapus foto menu"
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-[12.5px] font-medium text-[#BE123C] hover:bg-[#FFF1F2] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>

                <input
                  id="mm-img"
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://browser.septianari.my.id/..."
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] bg-white placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={available}
                  onChange={(e) => setAvailable(e.target.checked)}
                  className="w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
                />
                <span className="text-[13.5px] font-medium text-[#111827]">
                  Menu tersedia untuk dipesan
                </span>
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
                {editingItem ? 'Simpan Perubahan' : 'Simpan Menu'}
              </button>
            </div>
          </form>
        </div>
      )}
      <FileBrowserPickerModal
        open={fbPickerOpen}
        folder="menu"
        baseFolder={settings.storageBucketName || 'sajipos'}
        title="Pilih Foto Menu dari FileBrowser"
        onClose={() => setFbPickerOpen(false)}
        onSelect={(url) => {
          setFormError('');
          setImageUrl(url);
        }}
      />
    </div>
  );
}
