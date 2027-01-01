import { useMemo, useRef, useState } from 'react';
import { FolderOpen, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import type { GlobalSettings, MenuItem, PackageItem, PackageRecord } from '../types';
import { formatRupiah } from '../utils/format';
import { generateUniquePackageCode } from '../utils/codeGenerator';
import { MenuImage } from '../components/MenuImage';
import { FileBrowserPickerModal } from '../components/FileBrowserPickerModal';
import { uploadImageToFileBrowser } from '../utils/filebrowserStorage';

interface PaketPageProps {
  packages: PackageRecord[];
  lastPackageSeq?: number;
  menuItems: MenuItem[];
  settings: GlobalSettings;
  onSavePackage: (pkg: PackageRecord, isNew: boolean) => void;
  onToggleAvailability: (packageId: string) => void;
  onDeletePackage: (packageId: string) => void;
}

interface PackageRowDraft {
  rowId: string;
  menuItemId: string;
  qty: number;
}

const PAX_PRESETS = [2, 5, 10, 15, 20, 50];

function summarizeContents(items: PackageItem[]): string {
  if (!items || items.length === 0) return '-';
  return items.map((it) => `${it.qty}× ${it.name}`).join(', ');
}

export function PaketPage({
  packages,
  lastPackageSeq = 0,
  menuItems,
  settings,
  onSavePackage,
  onToggleAvailability,
  onDeletePackage,
}: PaketPageProps) {
  const menuById = useMemo(() => new Map(menuItems.map((m) => [m.id, m])), [menuItems]);
  const sortedMenuItems = useMemo(
    () => [...menuItems].sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [menuItems],
  );

  const [paxFilter, setPaxFilter] = useState<string>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'soldout'>('all');
  const [search, setSearch] = useState('');

  // Detail modal
  const [detailPkg, setDetailPkg] = useState<PackageRecord | null>(null);

  // Add/Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState<PackageRecord | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [paxInput, setPaxInput] = useState('10');
  const [price, setPrice] = useState('');
  const [pricePerPaxInput, setPricePerPaxInput] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [available, setAvailable] = useState(true);
  const [itemRows, setItemRows] = useState<PackageRowDraft[]>([]);
  const [formError, setFormError] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [fbPickerOpen, setFbPickerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError('');
    setUploadingImage(true);
    try {
      const uploaded = await uploadImageToFileBrowser(file, 'paket', settings);
      setImageUrl(uploaded.url);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal mengunggah foto paket ke FileBrowser.',
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const paxOptions = useMemo(() => {
    const unique = Array.from(new Set(packages.map((p) => p.pax || 1))).sort((a, b) => a - b);
    return unique;
  }, [packages]);

  const getNormalTotal = (items: PackageItem[]) =>
    items.reduce((sum, it) => {
      const m = menuById.get(it.menuItemId);
      return sum + (m ? m.price * it.qty : 0);
    }, 0);

  const filteredPackages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return packages
      .filter((pkg) => {
        if (paxFilter !== 'all' && String(pkg.pax || 1) !== paxFilter) return false;
        if (availabilityFilter === 'available' && !pkg.available) return false;
        if (availabilityFilter === 'soldout' && pkg.available) return false;
        if (q) {
          const itemsText = pkg.items.map((it) => it.name).join(' ');
          const hay = `${pkg.name} ${pkg.code} ${pkg.pax} orang pax ${pkg.description} ${itemsText}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.pax || 1) - (b.pax || 1) || a.name.localeCompare(b.name, 'id'));
  }, [packages, paxFilter, availabilityFilter, search]);

  const activeCount = useMemo(() => packages.filter((p) => p.available).length, [packages]);

  const openCreateModal = () => {
    setEditingPkg(null);
    setName('');
    setCode(generateUniquePackageCode(packages, lastPackageSeq));
    setPaxInput('10');
    setPrice('');
    setPricePerPaxInput('');
    setDescription('');
    setImageUrl('');
    setAvailable(true);
    setItemRows([]);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (pkg: PackageRecord) => {
    const safePax = Math.max(1, pkg.pax || 1);
    setEditingPkg(pkg);
    setName(pkg.name);
    setCode(pkg.code);
    setPaxInput(String(safePax));
    setPrice(String(pkg.price));
    setPricePerPaxInput(pkg.price > 0 ? String(Math.round(pkg.price / safePax)) : '');
    setDescription(pkg.description);
    setImageUrl(pkg.imageUrl || '');
    setAvailable(pkg.available);
    setItemRows(
      pkg.items.map((it, idx) => ({
        rowId: `pkrow-${Date.now()}-${idx}`,
        menuItemId: it.menuItemId,
        qty: Math.max(1, it.qty || 1),
      })),
    );
    setFormError('');
    setModalOpen(true);
  };

  const handlePaxChange = (rawVal: string) => {
    setPaxInput(rawVal);
    const nextPax = Math.max(1, Math.round(Number(rawVal) || 0));
    const numPrice = Number(price);
    if (price.trim() !== '' && !Number.isNaN(numPrice) && nextPax > 0) {
      setPricePerPaxInput(String(Math.round(numPrice / nextPax)));
    }
  };

  const handleTotalPriceChange = (rawVal: string) => {
    setPrice(rawVal);
    const safePax = Math.max(1, Math.round(Number(paxInput) || 1));
    const numPrice = Number(rawVal);
    if (rawVal.trim() === '' || Number.isNaN(numPrice)) {
      setPricePerPaxInput('');
    } else {
      setPricePerPaxInput(String(Math.round(numPrice / safePax)));
    }
  };

  const handlePricePerPaxChange = (rawVal: string) => {
    setPricePerPaxInput(rawVal);
    const safePax = Math.max(1, Math.round(Number(paxInput) || 1));
    const numPerPax = Number(rawVal);
    if (rawVal.trim() === '' || Number.isNaN(numPerPax)) {
      setPrice('');
    } else {
      setPrice(String(Math.round(numPerPax * safePax)));
    }
  };

  const addItemRow = () => {
    if (sortedMenuItems.length === 0) return;
    setItemRows((prev) => [
      ...prev,
      {
        rowId: `pkrow-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        menuItemId: sortedMenuItems[0].id,
        qty: Math.max(1, Math.round(Number(paxInput) || 1)),
      },
    ]);
  };

  const updateItemRow = (rowId: string, patch: Partial<PackageRowDraft>) => {
    setItemRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const removeItemRow = (rowId: string) => {
    setItemRows((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const draftNormalTotal = useMemo(
    () =>
      itemRows.reduce((sum, row) => {
        const m = menuById.get(row.menuItemId);
        return sum + (m ? m.price * Math.max(1, row.qty) : 0);
      }, 0),
    [itemRows, menuById],
  );

  const numericPrice = Number(price) || 0;
  const draftSavings =
    draftNormalTotal > 0 && price.trim() !== '' ? draftNormalTotal - numericPrice : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Nama paket wajib diisi.');
      return;
    }
    const parsedPax = Math.round(Number(paxInput));
    if (!paxInput.trim() || Number.isNaN(parsedPax) || parsedPax < 1) {
      setFormError('Jumlah orang (pax) minimal 1 orang.');
      return;
    }
    const parsedPrice = Number(price);
    if (!price.trim() || Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setFormError('Harga paket harus berupa angka 0 atau lebih.');
      return;
    }
    const trimmedUrl = imageUrl.trim();
    if (
      trimmedUrl &&
      !/^https?:\/\/.+/i.test(trimmedUrl) &&
      !trimmedUrl.startsWith('/api/storage/file?')
    ) {
      setFormError('URL foto paket harus diawali http://, https://, atau hasil unggahan FileBrowser.');
      return;
    }

    // Gabungkan menu duplikat jika user mengisi rincian menu
    const mergedMap = new Map<string, PackageItem>();
    for (const r of itemRows) {
      if (!r.menuItemId) continue;
      const m = menuById.get(r.menuItemId);
      if (!m) continue;
      const existing = mergedMap.get(m.id);
      if (existing) {
        existing.qty += Math.max(1, r.qty);
      } else {
        mergedMap.set(m.id, {
          menuItemId: m.id,
          name: m.name,
          qty: Math.max(1, r.qty),
        });
      }
    }

    setFormError('');
    const saved: PackageRecord = {
      id: editingPkg ? editingPkg.id : `pkg-${Date.now()}`,
      code: editingPkg ? editingPkg.code : generateUniquePackageCode(packages, lastPackageSeq),
      name: name.trim(),
      pax: Math.max(1, Math.min(10000, parsedPax)),
      price: Math.max(0, parsedPrice),
      description: description.trim(),
      imageUrl: trimmedUrl || undefined,
      items: Array.from(mergedMap.values()),
      available,
    };

    onSavePackage(saved, !editingPkg);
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
              placeholder="Cari paket (mis. 5 orang, 10 orang, liwet)..."
              className="w-full h-10 pl-10 pr-4 rounded-lg bg-white border border-[#E4E7EC] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter kapasitas orang"
            value={paxFilter}
            onChange={(e) => setPaxFilter(e.target.value)}
            className="h-10 px-3 rounded-lg bg-white border border-[#E4E7EC] text-[13.5px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
          >
            <option value="all">Semua Kapasitas</option>
            {paxOptions.map((pax) => (
              <option key={pax} value={String(pax)}>
                Untuk {pax} Orang
              </option>
            ))}
          </select>

          <select
            aria-label="Filter ketersediaan paket"
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value as 'all' | 'available' | 'soldout')}
            className="h-10 px-3 rounded-lg bg-white border border-[#E4E7EC] text-[13.5px] text-[#111827] focus:border-[#0F5132] focus:outline-none cursor-pointer"
          >
            <option value="all">Semua Status</option>
            <option value="available">Tersedia</option>
            <option value="soldout">Habis</option>
          </select>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-[13px] text-[#6B7280] tabular-nums hidden sm:inline">
            {activeCount} / {packages.length} tersedia
          </span>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Paket</span>
          </button>
        </div>
      </div>

      {/* Packages Table */}
      {filteredPackages.length === 0 ? (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-12 text-center">
          <p className="text-[15px] font-medium text-[#111827]">
            {packages.length === 0 ? 'Belum ada paket makanan' : 'Paket tidak ditemukan'}
          </p>
          <p className="text-[13.5px] text-[#6B7280] mt-1">
            {packages.length === 0
              ? 'Buat paketan makanan berdasarkan jumlah orang (misalnya untuk 5 orang, 10 orang, atau 20 orang).'
              : 'Ubah kata kunci pencarian atau filter kapasitas.'}
          </p>
        </div>
      ) : (
        <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[880px]">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                  <th className="py-3 px-5">Kode</th>
                  <th className="py-3 px-4">Nama Paket</th>
                  <th className="py-3 px-4">Kapasitas</th>
                  <th className="py-3 px-4">Isi / Keterangan</th>
                  <th className="py-3 px-4 text-right">Harga / Orang</th>
                  <th className="py-3 px-4 text-right">Harga Paket</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
                {filteredPackages.map((pkg) => {
                  const safePax = Math.max(1, pkg.pax || 1);
                  const perPax = Math.round(pkg.price / safePax);
                  const normalTotal = getNormalTotal(pkg.items);
                  const savings = normalTotal > 0 ? normalTotal - pkg.price : 0;
                  const infoText =
                    pkg.items.length > 0 ? summarizeContents(pkg.items) : pkg.description || '-';

                  return (
                    <tr key={pkg.id} className="hover:bg-[#F8F9FA]">
                      <td className="py-3.5 px-5 font-mono tabular-nums text-[#6B7280]">
                        {pkg.code}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#111827]">{pkg.name}</p>
                        {pkg.items.length > 0 && pkg.description && (
                          <p className="text-[12px] text-[#6B7280] truncate max-w-[240px]">
                            {pkg.description}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-mono font-semibold tabular-nums text-[#0F5132]">
                          {safePax} orang
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-[#4B5563] max-w-[260px]">
                        <p className="truncate" title={infoText}>
                          {infoText}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4B5563]">
                        {formatRupiah(perPax)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <p className="font-mono tabular-nums font-semibold text-[#111827]">
                          {formatRupiah(pkg.price)}
                        </p>
                        {savings > 0 && (
                          <p className="text-[11.5px] font-mono tabular-nums text-[#15803D]">
                            Hemat {formatRupiah(savings)}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onToggleAvailability(pkg.id)}
                          className={`text-[13px] font-medium cursor-pointer hover:underline ${
                            pkg.available ? 'text-[#15803D]' : 'text-[#BE123C]'
                          }`}
                        >
                          {pkg.available ? 'Tersedia' : 'Habis'}
                        </button>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setDetailPkg(pkg)}
                            className="text-[13px] font-medium text-[#0F5132] hover:underline cursor-pointer"
                          >
                            Detail
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(pkg)}
                            className="text-[13px] font-medium text-[#4B5563] hover:text-[#111827] hover:underline cursor-pointer"
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (detailPkg?.id === pkg.id) setDetailPkg(null);
                              onDeletePackage(pkg.id);
                            }}
                            className="text-[13px] font-medium text-[#BE123C] hover:underline cursor-pointer"
                          >
                            Hapus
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
      )}

      {/* Modal Detail Paket */}
      {detailPkg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Detail ${detailPkg.name}`}
          onClick={() => setDetailPkg(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between gap-3 bg-[#F8F9FA]">
              <h2 className="font-display text-[15.5px] font-semibold text-[#111827]">
                Detail Paket Makanan
              </h2>
              <button
                type="button"
                onClick={() => setDetailPkg(null)}
                aria-label="Tutup detail paket"
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#E4E7EC] hover:text-[#111827] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="aspect-[16/10] w-full bg-[#F2F4F7] border-b border-[#E4E7EC]">
              <MenuImage
                src={detailPkg.imageUrl}
                alt={detailPkg.name}
                categoryLabel={`Paket ${detailPkg.pax || 1} Orang`}
                className="w-full h-full"
              />
            </div>

            <div className="p-5 space-y-4 max-h-[60vh] overflow-y-auto">
              <div>
                <p className="text-[12px] text-[#6B7280]">
                  Paket {detailPkg.pax || 1} Orang ·{' '}
                  <span className="font-mono tabular-nums">{detailPkg.code}</span>
                </p>
                <h3 className="font-display text-[18px] font-semibold text-[#111827] mt-1 leading-snug">
                  {detailPkg.name}
                </h3>
              </div>

              <dl className="grid grid-cols-3 gap-3 pt-3 border-t border-[#F2F4F7] text-[13.5px]">
                <div>
                  <dt className="text-[12px] text-[#6B7280]">Kapasitas</dt>
                  <dd className="font-mono text-[14.5px] font-semibold tabular-nums text-[#111827] mt-0.5">
                    {detailPkg.pax || 1} orang
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[#6B7280]">Harga / Orang</dt>
                  <dd className="font-mono text-[13.5px] font-medium tabular-nums text-[#4B5563] mt-0.5">
                    {formatRupiah(Math.round(detailPkg.price / Math.max(1, detailPkg.pax || 1)))}
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[#6B7280]">Harga Paket</dt>
                  <dd className="font-mono text-[14.5px] font-semibold tabular-nums text-[#0F5132] mt-0.5">
                    {formatRupiah(detailPkg.price)}
                  </dd>
                </div>
              </dl>

              {detailPkg.description && (
                <div className="pt-3 border-t border-[#F2F4F7]">
                  <p className="text-[12px] text-[#6B7280] mb-1">Deskripsi / Keterangan Menu</p>
                  <p className="text-[13.5px] text-[#374151] leading-relaxed">
                    {detailPkg.description}
                  </p>
                </div>
              )}

              {detailPkg.items.length > 0 && (
                <div className="pt-3 border-t border-[#F2F4F7]">
                  <p className="text-[12px] text-[#6B7280] mb-2">Rincian Item Menu</p>
                  <ul className="divide-y divide-[#F2F4F7] border border-[#E4E7EC] rounded-lg text-[13.5px]">
                    {detailPkg.items.map((it) => {
                      const m = menuById.get(it.menuItemId);
                      return (
                        <li
                          key={`${it.menuItemId}-${it.name}`}
                          className="px-3.5 py-2 flex items-center justify-between gap-2"
                        >
                          <span className="text-[#111827]">
                            <span className="font-mono font-semibold tabular-nums mr-1.5">
                              {it.qty}×
                            </span>
                            {m?.name || it.name}
                          </span>
                          <span className="font-mono tabular-nums text-[12.5px] text-[#6B7280]">
                            {m ? formatRupiah(m.price * it.qty) : '-'}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const target = detailPkg;
                  setDetailPkg(null);
                  openEditModal(target);
                }}
                className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] cursor-pointer"
              >
                Ubah Paket
              </button>
              <button
                type="button"
                onClick={() => setDetailPkg(null)}
                className="px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Ubah Paket */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingPkg ? 'Ubah Paket' : 'Tambah Paket'}
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            noValidate
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
              <h2 className="font-display text-[16px] font-semibold text-[#111827]">
                {editingPkg ? 'Ubah Paket Makanan' : 'Tambah Paket Makanan'}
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
                  <label htmlFor="pk-name" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Nama Paket <span className="text-[#BE123C]">*</span>
                  </label>
                  <input
                    id="pk-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Paket Nasi Liwet 10 Orang"
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="pk-code" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Kode Paket <span className="text-[11px] font-normal text-[#6B7280]">(Otomatis)</span>
                  </label>
                  <input
                    id="pk-code"
                    type="text"
                    value={code}
                    readOnly
                    aria-readonly="true"
                    title="Kode dibuat otomatis oleh sistem dan tidak dapat diubah"
                    className="w-full h-10 px-3 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] text-[#6B7280] font-mono text-[13.5px] cursor-not-allowed select-all focus:outline-none"
                  />
                </div>
              </div>

              {/* Jumlah Orang (Pax) + Preset */}
              <div className="space-y-2">
                <label htmlFor="pk-pax" className="block text-[13px] font-medium text-[#374151]">
                  Untuk Berapa Orang (Pax)? <span className="text-[#BE123C]">*</span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-32 shrink-0">
                    <input
                      id="pk-pax"
                      type="number"
                      min={1}
                      max={10000}
                      required
                      value={paxInput}
                      onChange={(e) => handlePaxChange(e.target.value)}
                      className="w-full h-10 pl-3 pr-14 rounded-lg border border-[#D0D5DD] font-mono font-semibold tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
                    />
                    <span className="text-[12.5px] text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                      orang
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {PAX_PRESETS.map((preset) => {
                      const active = Number(paxInput) === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handlePaxChange(String(preset))}
                          className={`px-2.5 h-9 rounded-lg border text-[12.5px] font-medium tabular-nums transition-colors cursor-pointer ${
                            active
                              ? 'border-[#0F5132] bg-[#EBF3EE] text-[#0F5132]'
                              : 'border-[#E4E7EC] bg-white text-[#4B5563] hover:bg-[#F2F4F7]'
                          }`}
                        >
                          {preset} org
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Dual-linked Harga Paket & Harga per Orang */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pk-price-per-pax" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Harga per Orang (Rp)
                  </label>
                  <input
                    id="pk-price-per-pax"
                    type="number"
                    min={0}
                    value={pricePerPaxInput}
                    onChange={(e) => handlePricePerPaxChange(e.target.value)}
                    placeholder="35000"
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                  <p className="text-[11.5px] text-[#6B7280] mt-1">
                    Otomatis menghitung total harga paket.
                  </p>
                </div>
                <div>
                  <label htmlFor="pk-price" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Total Harga Paket (Rp) <span className="text-[#BE123C]">*</span>
                  </label>
                  <input
                    id="pk-price"
                    type="number"
                    required
                    min={0}
                    value={price}
                    onChange={(e) => handleTotalPriceChange(e.target.value)}
                    placeholder="350000"
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono font-semibold tabular-nums text-[14px] text-[#0F5132] focus:border-[#0F5132] focus:outline-none"
                  />
                  <p className="text-[11.5px] text-[#6B7280] mt-1">
                    Untuk {Math.max(1, Math.round(Number(paxInput) || 1))} orang per paket.
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="pk-desc" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Deskripsi / Isi Paket Makanan
                </label>
                <textarea
                  id="pk-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Nasi liwet, ayam bakar, tahu tempe, sambal, lalapan, kerupuk, es teh"
                  className="w-full p-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              {/* Rincian Menu (Opsional) */}
              <div className="space-y-2.5 pt-2 border-t border-[#F2F4F7]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[13px] font-medium text-[#374151]">
                      Rincian Item Menu (Opsional)
                    </span>
                    <p className="text-[11.5px] text-[#6B7280]">
                      Pilih menu satuan jika ingin membandingkan total harga normal.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={sortedMenuItems.length === 0}
                    onClick={addItemRow}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] disabled:opacity-50 text-[12.5px] font-medium text-[#111827] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Menu</span>
                  </button>
                </div>

                {itemRows.length > 0 && (
                  <div className="space-y-2">
                    {itemRows.map((row, idx) => {
                      const m = menuById.get(row.menuItemId);
                      const rowSubtotal = m ? m.price * Math.max(1, row.qty) : 0;
                      return (
                        <div key={row.rowId} className="grid grid-cols-12 gap-2 items-center">
                          <div className="col-span-6 sm:col-span-7">
                            <select
                              aria-label={`Menu isi paket baris ${idx + 1}`}
                              value={row.menuItemId}
                              onChange={(e) =>
                                updateItemRow(row.rowId, { menuItemId: e.target.value })
                              }
                              className="w-full h-9 px-2.5 rounded-lg border border-[#D0D5DD] text-[13px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
                            >
                              {sortedMenuItems.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.name} — {formatRupiah(item.price)}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-span-2">
                            <input
                              type="number"
                              min={1}
                              aria-label={`Jumlah menu baris ${idx + 1}`}
                              value={row.qty}
                              onChange={(e) =>
                                updateItemRow(row.rowId, {
                                  qty: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="w-full h-9 px-2 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[13px] text-center focus:border-[#0F5132] focus:outline-none"
                            />
                          </div>
                          <div className="col-span-3 sm:col-span-2 text-right font-mono tabular-nums text-[12px] text-[#4B5563] truncate">
                            {formatRupiah(rowSubtotal)}
                          </div>
                          <div className="col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => removeItemRow(row.rowId)}
                              aria-label={`Hapus baris menu ${idx + 1}`}
                              className="p-1.5 rounded-md text-[#6B7280] hover:text-[#BE123C] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {draftNormalTotal > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-[#F8F9FA] border border-[#E4E7EC] text-[12.5px]">
                    <span className="text-[#4B5563]">
                      Total Harga Normal:{' '}
                      <strong className="font-mono tabular-nums text-[#111827]">
                        {formatRupiah(draftNormalTotal)}
                      </strong>
                    </span>
                    {price.trim() !== '' && (
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          draftSavings > 0
                            ? 'text-[#15803D]'
                            : draftSavings < 0
                            ? 'text-[#B45309]'
                            : 'text-[#6B7280]'
                        }`}
                      >
                        {draftSavings > 0
                          ? `Hemat ${formatRupiah(draftSavings)}`
                          : draftSavings < 0
                          ? `Selisih +${formatRupiah(Math.abs(draftSavings))}`
                          : 'Harga sama'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="pk-img" className="block text-[13px] font-medium text-[#374151]">
                  Foto Paket (FileBrowser / URL)
                </label>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  {imageUrl.trim() && (
                    <div className="w-20 h-14 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] overflow-hidden shrink-0">
                      <MenuImage
                        src={imageUrl.trim()}
                        alt={name || 'Pratinjau foto paket'}
                        categoryLabel={`Paket ${paxInput || 1} Org`}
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
                      aria-label="Upload foto paket ke FileBrowser"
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
                        aria-label="Hapus foto paket"
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-[12.5px] font-medium text-[#BE123C] hover:bg-[#FFF1F2] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>

                <input
                  id="pk-img"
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
                  Paket tersedia untuk dipesan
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
                {editingPkg ? 'Simpan Perubahan' : 'Simpan Paket'}
              </button>
            </div>
          </form>
        </div>
      )}
      <FileBrowserPickerModal
        open={fbPickerOpen}
        folder="paket"
        baseFolder={settings.storageBucketName || 'sajipos'}
        title="Pilih Foto Paket dari FileBrowser"
        onClose={() => setFbPickerOpen(false)}
        onSelect={(url) => {
          setFormError('');
          setImageUrl(url);
        }}
      />
    </div>
  );
}
