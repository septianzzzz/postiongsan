import { Fragment, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { INITIAL_SETTINGS } from '../data/mockData';
import type {
  GlobalSettings,
  IngredientRecord,
  MenuItem,
  Order,
  PackageRecord,
} from '../types';
import { downloadCsv, formatRupiah, formatShortDate, getTodayIso } from '../utils/format';
import { downloadAkumulasiBahanPdf } from '../utils/rekapPdf';

interface BahanPageProps {
  ingredients: IngredientRecord[];
  orders?: Order[];
  menuItems?: MenuItem[];
  packages?: PackageRecord[];
  settings?: GlobalSettings;
  onSaveIngredient: (item: IngredientRecord, isNew: boolean) => void;
  onDeleteIngredient: (ingredientId: string) => void;
}

const UNIT_CONVERSION: Record<string, { group: 'mass' | 'volume'; toBase: number }> = {
  g: { group: 'mass', toBase: 1 },
  gr: { group: 'mass', toBase: 1 },
  gram: { group: 'mass', toBase: 1 },
  kg: { group: 'mass', toBase: 1000 },
  kilogram: { group: 'mass', toBase: 1000 },
  ml: { group: 'volume', toBase: 1 },
  l: { group: 'volume', toBase: 1000 },
  ltr: { group: 'volume', toBase: 1000 },
  liter: { group: 'volume', toBase: 1000 },
};

function convertUnit(value: number, fromUnit: string, toUnit: string): number | null {
  const fromNorm = fromUnit.trim().toLowerCase();
  const toNorm = toUnit.trim().toLowerCase();
  if (fromNorm === toNorm) return value;
  const fromInfo = UNIT_CONVERSION[fromNorm];
  const toInfo = UNIT_CONVERSION[toNorm];
  if (!fromInfo || !toInfo || fromInfo.group !== toInfo.group) return null;
  return (value * fromInfo.toBase) / toInfo.toBase;
}

function formatQty(value: number): string {
  const safe = Number.isFinite(value) ? Number(value.toFixed(3)) : 0;
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(safe);
}

interface MenuUsageDetail {
  menuName: string;
  portions: number;
  qtyUsed: number;
}

interface AccumulatedIngredientRow {
  key: string;
  ingredientId?: string;
  name: string;
  category: string;
  unit: string;
  totalQty: number;
  orderCount: number;
  currentStock: number | null;
  stockUnit: string | null;
  stockDiff: number | null;
  isMatchedUnit: boolean;
  menuBreakdown: MenuUsageDetail[];
}

export function BahanPage({
  ingredients,
  orders = [],
  menuItems = [],
  packages = [],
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
  const [activeTab, setActiveTab] = useState<'bahan' | 'akumulasi'>('bahan');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'aman' | 'menipis'>('all');

  // Akumulasi Bahan filters
  const [todayIso, setTodayIso] = useState(() => getTodayIso());
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = getTodayIso();
      setTodayIso((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const [accDateMode, setAccDateMode] = useState<'all' | 'today' | 'range'>('all');
  const [accStartDate, setAccStartDate] = useState(() => getTodayIso());
  const [accEndDate, setAccEndDate] = useState(() => getTodayIso());
  const [accStatusFilter, setAccStatusFilter] = useState<'aktif' | 'proses' | 'selesai' | 'semua'>('aktif');
  const [accCategoryFilter, setAccCategoryFilter] = useState('all');
  const [accSearch, setAccSearch] = useState('');
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);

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

  const ingredientById = useMemo(
    () => new Map(ingredients.map((i) => [i.id, i])),
    [ingredients],
  );
  const ingredientByName = useMemo(
    () => new Map(ingredients.map((i) => [i.name.trim().toLowerCase(), i])),
    [ingredients],
  );
  const menuById = useMemo(
    () => new Map(menuItems.map((m) => [m.id, m])),
    [menuItems],
  );
  const menuByName = useMemo(
    () => new Map(menuItems.map((m) => [m.name.trim().toLowerCase(), m])),
    [menuItems],
  );
  const packageById = useMemo(
    () => new Map(packages.map((p) => [p.id, p])),
    [packages],
  );

  const accumulatedOrders = useMemo(() => {
    return orders.filter((ord) => {
      // Hapus otomatis bahan dari pesanan yang sudah melewati tanggal pesanan
      if (!ord.date || ord.date < todayIso) return false;

      if (accStatusFilter === 'aktif' && ord.status === 'Dibatalkan') return false;
      if (accStatusFilter === 'proses' && ord.status !== 'Menunggu' && ord.status !== 'Diproses') {
        return false;
      }
      if (accStatusFilter === 'selesai' && ord.status !== 'Selesai') return false;

      if (accDateMode === 'today' && ord.date !== todayIso) return false;
      if (accDateMode === 'range') {
        if (accStartDate && ord.date < accStartDate) return false;
        if (accEndDate && ord.date > accEndDate) return false;
      }
      return true;
    });
  }, [orders, todayIso, accDateMode, accStartDate, accEndDate, accStatusFilter]);

  const accumulationData = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        ingredientId?: string;
        name: string;
        category: string;
        unit: string;
        totalQty: number;
        orderIds: Set<string>;
        currentStock: number | null;
        stockUnit: string | null;
        isMatchedUnit: boolean;
        menuMap: Map<string, MenuUsageDetail>;
      }
    >();

    const addUsage = (
      orderId: string,
      menuItem: MenuItem,
      totalPortions: number,
    ) => {
      if (!menuItem.compositions || menuItem.compositions.length === 0 || totalPortions <= 0) {
        return;
      }
      menuItem.compositions.forEach((comp) => {
        const compName = (comp.name || '').trim();
        const compQty = Math.max(0, Number(comp.qty) || 0);
        const compUnit = (comp.unit || '').trim();
        if (!compName || compQty <= 0) return;

        const master =
          (comp.ingredientId ? ingredientById.get(comp.ingredientId) : undefined) ||
          ingredientByName.get(compName.toLowerCase());

        let targetUnit = compUnit || master?.unit || '-';
        let convertedUsage = compQty * totalPortions;
        let isMatchedUnit = false;

        if (master && compUnit) {
          const converted = convertUnit(convertedUsage, compUnit, master.unit);
          if (converted !== null) {
            convertedUsage = converted;
            targetUnit = master.unit;
            isMatchedUnit = true;
          }
        } else if (master && !compUnit) {
          targetUnit = master.unit;
          isMatchedUnit = true;
        }

        const key = master
          ? `ing:${master.id}::${targetUnit.toLowerCase()}`
          : `name:${compName.toLowerCase()}::${targetUnit.toLowerCase()}`;

        const existing = map.get(key);
        if (existing) {
          existing.totalQty += convertedUsage;
          existing.orderIds.add(orderId);
          const prevMenu = existing.menuMap.get(menuItem.id);
          if (prevMenu) {
            prevMenu.portions += totalPortions;
            prevMenu.qtyUsed += convertedUsage;
          } else {
            existing.menuMap.set(menuItem.id, {
              menuName: menuItem.name,
              portions: totalPortions,
              qtyUsed: convertedUsage,
            });
          }
        } else {
          const menuMap = new Map<string, MenuUsageDetail>();
          menuMap.set(menuItem.id, {
            menuName: menuItem.name,
            portions: totalPortions,
            qtyUsed: convertedUsage,
          });
          map.set(key, {
            key,
            ingredientId: master?.id,
            name: master?.name || compName,
            category: master?.category || 'Lainnya',
            unit: targetUnit,
            totalQty: convertedUsage,
            orderIds: new Set([orderId]),
            currentStock: master ? master.stock : null,
            stockUnit: master ? master.unit : null,
            isMatchedUnit,
            menuMap,
          });
        }
      });
    };

    accumulatedOrders.forEach((ord) => {
      ord.items.forEach((orderItem) => {
        const orderQty = Math.max(0, Number(orderItem.qty) || 0);
        if (orderQty <= 0) return;

        const isPackage = orderItem.itemType === 'paket' || Boolean(orderItem.packageId);
        if (isPackage) {
          const pkgItems =
            orderItem.packageItems && orderItem.packageItems.length > 0
              ? orderItem.packageItems
              : packageById.get(orderItem.packageId || orderItem.menuItemId)?.items || [];
          pkgItems.forEach((pkgIt) => {
            const matchedMenu =
              menuById.get(pkgIt.menuItemId) ||
              menuByName.get((pkgIt.name || '').trim().toLowerCase());
            if (!matchedMenu) return;
            const pkgQty = Math.max(0, Number(pkgIt.qty) || 0);
            addUsage(ord.id, matchedMenu, orderQty * pkgQty);
          });
        } else {
          const matchedMenu =
            menuById.get(orderItem.menuItemId) ||
            menuByName.get((orderItem.name || '').trim().toLowerCase());
          if (!matchedMenu) return;
          addUsage(ord.id, matchedMenu, orderQty);
        }
      });
    });

    const rows: AccumulatedIngredientRow[] = Array.from(map.values())
      .map((entry) => ({
        key: entry.key,
        ingredientId: entry.ingredientId,
        name: entry.name,
        category: entry.category,
        unit: entry.unit,
        totalQty: Number(entry.totalQty.toFixed(3)),
        orderCount: entry.orderIds.size,
        currentStock: entry.currentStock,
        stockUnit: entry.stockUnit,
        stockDiff:
          entry.isMatchedUnit && entry.currentStock !== null
            ? Number((entry.currentStock - entry.totalQty).toFixed(3))
            : null,
        isMatchedUnit: entry.isMatchedUnit,
        menuBreakdown: Array.from(entry.menuMap.values()).sort((a, b) => b.qtyUsed - a.qtyUsed),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));

    return rows;
  }, [accumulatedOrders, ingredientById, ingredientByName, menuById, menuByName, packageById]);

  const accCategories = useMemo(() => {
    const set = new Set<string>(allCategories);
    accumulationData.forEach((r) => set.add(r.category));
    return Array.from(set);
  }, [allCategories, accumulationData]);

  const filteredAccumulation = useMemo(() => {
    const q = accSearch.trim().toLowerCase();
    return accumulationData.filter((row) => {
      if (accCategoryFilter !== 'all' && row.category !== accCategoryFilter) return false;
      if (q) {
        const hay = `${row.name} ${row.category} ${row.menuBreakdown.map((m) => m.menuName).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [accumulationData, accCategoryFilter, accSearch]);

  const shortageCount = useMemo(
    () => accumulationData.filter((r) => r.stockDiff !== null && r.stockDiff < 0).length,
    [accumulationData],
  );

  const handleExportAccumulationCsv = () => {
    downloadCsv(
      'akumulasi-bahan.csv',
      [
        'Nama Bahan',
        'Kategori',
        'Total Kebutuhan',
        'Satuan',
        'Jumlah Pesanan',
        'Stok Saat Ini',
        'Selisih Stok',
        'Rincian Menu',
      ],
      filteredAccumulation.map((row) => [
        row.name,
        row.category,
        Number(row.totalQty.toFixed(3)),
        row.unit,
        row.orderCount,
        row.currentStock !== null ? `${row.currentStock} ${row.stockUnit || row.unit}` : '-',
        row.stockDiff !== null ? `${row.stockDiff} ${row.unit}` : '-',
        row.menuBreakdown.map((m) => `${m.menuName} (${m.portions}x: ${formatQty(m.qtyUsed)} ${row.unit})`).join('; '),
      ]),
    );
  };

  const handleExportAccumulationPdf = () => {
    const statusLabelMap: Record<'aktif' | 'proses' | 'selesai' | 'semua', string> = {
      aktif: 'Aktif (Kecuali Dibatalkan)',
      proses: 'Menunggu / Diproses',
      selesai: 'Selesai',
      semua: 'Semua Pesanan',
    };
    const periodLabel =
      accDateMode === 'today'
        ? `Hari Ini (${formatShortDate(todayIso)})`
        : accDateMode === 'range'
        ? `${accStartDate ? formatShortDate(accStartDate) : formatShortDate(todayIso)} s.d. ${
            accEndDate ? formatShortDate(accEndDate) : 'Akhir'
          }`
        : 'Hari Ini & Mendatang';
    const filenameSlug =
      accDateMode === 'today'
        ? `akumulasi-bahan-${todayIso}`
        : accDateMode === 'range'
        ? `akumulasi-bahan-${accStartDate || todayIso}_${accEndDate || 'akhir'}`
        : 'akumulasi-bahan-aktif';

    downloadAkumulasiBahanPdf({
      rows: filteredAccumulation.map((row) => ({
        name: row.name,
        category: row.category,
        totalQtyText: `${formatQty(row.totalQty)} ${row.unit}`,
        currentStockText:
          row.currentStock !== null
            ? `${formatQty(row.currentStock)} ${row.stockUnit || row.unit}`
            : '-',
        stockDiffText:
          row.stockDiff !== null
            ? `${row.stockDiff > 0 ? '+' : ''}${formatQty(row.stockDiff)} ${row.unit}`
            : '-',
        isShortage: row.stockDiff !== null && row.stockDiff < 0,
        orderCount: row.orderCount,
        menuBreakdownText: row.menuBreakdown
          .map((m) => `${m.menuName} (${formatQty(m.portions)} porsi: ${formatQty(m.qtyUsed)} ${row.unit})`)
          .join(', '),
      })),
      orderCount: accumulatedOrders.length,
      shortageCount: filteredAccumulation.filter((r) => r.stockDiff !== null && r.stockDiff < 0).length,
      periodLabel,
      statusLabel: statusLabelMap[accStatusFilter],
      categoryLabel: accCategoryFilter,
      filenameSlug,
      settings,
    });
  };

  return (
    <div className="space-y-5">
      {/* Tab Menu Halaman Bahan */}
      <div
        role="tablist"
        aria-label="Tab menu bahan"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'bahan'}
          onClick={() => setActiveTab('bahan')}
          className={`px-4 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'bahan'
              ? 'bg-[#0F5132] text-white'
              : 'bg-white border border-[#E4E7EC] text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827]'
          }`}
        >
          Data Bahan ({totalCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'akumulasi'}
          onClick={() => setActiveTab('akumulasi')}
          className={`px-4 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'akumulasi'
              ? 'bg-[#0F5132] text-white'
              : 'bg-white border border-[#E4E7EC] text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827]'
          }`}
        >
          Akumulasi Bahan ({accumulationData.length})
        </button>
      </div>

      {activeTab === 'akumulasi' ? (
        <div className="space-y-5">
          {/* KPI Akumulasi */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5">
              <p className="text-[12.5px] font-medium text-[#6B7280]">Transaksi Dihitung</p>
              <p className="mt-1 font-mono text-[22px] font-semibold tabular-nums text-[#111827]">
                {accumulatedOrders.length}
              </p>
            </div>
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5">
              <p className="text-[12.5px] font-medium text-[#6B7280]">Jenis Bahan Terpakai</p>
              <p className="mt-1 font-mono text-[22px] font-semibold tabular-nums text-[#0F5132]">
                {accumulationData.length}
              </p>
            </div>
            <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5">
              <p className="text-[12.5px] font-medium text-[#6B7280]">Bahan Kurang dari Stok</p>
              <p
                className={`mt-1 font-mono text-[22px] font-semibold tabular-nums ${
                  shortageCount > 0 ? 'text-[#BE123C]' : 'text-[#15803D]'
                }`}
              >
                {shortageCount}
              </p>
            </div>
          </div>

          {/* Filter Akumulasi */}
          <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
              <div className="relative lg:col-span-3">
                <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={accSearch}
                  onChange={(e) => setAccSearch(e.target.value)}
                  placeholder="Cari nama bahan atau menu..."
                  className="w-full h-10 pl-10 pr-4 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
              <div className="lg:col-span-2">
                <select
                  aria-label="Filter tanggal pesanan"
                  value={accDateMode}
                  onChange={(e) => setAccDateMode(e.target.value as 'all' | 'today' | 'range')}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
                >
                  <option value="all">Hari Ini &amp; Mendatang</option>
                  <option value="today">Hari Ini</option>
                  <option value="range">Rentang Tanggal</option>
                </select>
              </div>
              <div className="lg:col-span-3">
                <select
                  aria-label="Filter status pesanan"
                  value={accStatusFilter}
                  onChange={(e) =>
                    setAccStatusFilter(e.target.value as 'aktif' | 'proses' | 'selesai' | 'semua')
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
                >
                  <option value="aktif">Aktif (Kecuali Dibatalkan)</option>
                  <option value="proses">Menunggu / Diproses</option>
                  <option value="selesai">Selesai</option>
                  <option value="semua">Semua Pesanan</option>
                </select>
              </div>
              <div className="lg:col-span-2">
                <select
                  aria-label="Filter kategori akumulasi bahan"
                  value={accCategoryFilter}
                  onChange={(e) => setAccCategoryFilter(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
                >
                  <option value="all">Semua Kategori</option>
                  {accCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleExportAccumulationCsv}
                  disabled={filteredAccumulation.length === 0}
                  className="h-10 px-3 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] disabled:opacity-50 text-[13px] font-medium text-[#111827] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportAccumulationPdf}
                  disabled={filteredAccumulation.length === 0}
                  className="h-10 px-3 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>PDF</span>
                </button>
              </div>
            </div>

            {accDateMode === 'range' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                <div>
                  <label htmlFor="acc-start" className="block text-[12px] font-medium text-[#4B5563] mb-1">
                    Dari Tanggal
                  </label>
                  <input
                    id="acc-start"
                    type="date"
                    value={accStartDate}
                    onChange={(e) => setAccStartDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-[13px] text-[#111827] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="acc-end" className="block text-[12px] font-medium text-[#4B5563] mb-1">
                    Sampai Tanggal
                  </label>
                  <input
                    id="acc-end"
                    type="date"
                    value={accEndDate}
                    onChange={(e) => setAccEndDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] text-[13px] text-[#111827] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Tabel Akumulasi */}
          <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="px-5 py-3 bg-[#F8F9FA] border-b border-[#E4E7EC] text-[12.5px] text-[#4B5563]">
              Akumulasi dihitung otomatis dari komposisi setiap <strong>Menu Makanan</strong> (termasuk menu di dalam <strong>Paket</strong>) untuk pesanan hari ini dan mendatang. Bahan dari pesanan yang telah melewati tanggal pesanan otomatis dihapus dari daftar ini.
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                    <th className="py-3 px-5">Nama Bahan</th>
                    <th className="py-3 px-4">Kategori</th>
                    <th className="py-3 px-4 text-right">Total Kebutuhan</th>
                    <th className="py-3 px-4 text-right">Stok Saat Ini</th>
                    <th className="py-3 px-4 text-right">Selisih Stok</th>
                    <th className="py-3 px-4 text-right">Pesanan</th>
                    <th className="py-3 px-5 text-right">Rincian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
                  {filteredAccumulation.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 px-5 text-center text-[#6B7280]">
                        {accumulatedOrders.length === 0
                          ? 'Belum ada pesanan hari ini atau mendatang pada filter yang dipilih.'
                          : accumulationData.length === 0
                          ? 'Transaksi ditemukan, namun menu pada pesanan tersebut belum memiliki komposisi bahan. Tambahkan komposisi di halaman Menu Makanan.'
                          : 'Tidak ada bahan akumulasi yang cocok dengan filter pencarian.'}
                      </td>
                    </tr>
                  ) : (
                    filteredAccumulation.map((row) => {
                      const isExpanded = expandedRowKey === row.key;
                      const isShortage = row.stockDiff !== null && row.stockDiff < 0;
                      return (
                        <Fragment key={row.key}>
                          <tr className="hover:bg-[#F8F9FA] transition-colors">
                            <td className="py-3.5 px-5 font-medium text-[#111827]">
                              {row.name}
                            </td>
                            <td className="py-3.5 px-4 text-[#4B5563]">{row.category}</td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0F5132] whitespace-nowrap">
                              {formatQty(row.totalQty)} {row.unit}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#374151] whitespace-nowrap">
                              {row.currentStock !== null
                                ? `${formatQty(row.currentStock)} ${row.stockUnit || row.unit}`
                                : '-'}
                            </td>
                            <td
                              className={`py-3.5 px-4 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                                row.stockDiff === null
                                  ? 'text-[#9CA3AF]'
                                  : isShortage
                                  ? 'text-[#BE123C]'
                                  : 'text-[#15803D]'
                              }`}
                            >
                              {row.stockDiff === null
                                ? '-'
                                : `${row.stockDiff > 0 ? '+' : ''}${formatQty(row.stockDiff)} ${row.unit}`}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4B5563] whitespace-nowrap">
                              {row.orderCount}
                            </td>
                            <td className="py-3.5 px-5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setExpandedRowKey(isExpanded ? null : row.key)}
                                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#0F5132] hover:underline cursor-pointer"
                              >
                                <span>{isExpanded ? 'Tutup' : 'Menu'}</span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-[#F8F9FA]/80">
                              <td colSpan={7} className="px-5 py-3">
                                <p className="text-[12px] font-medium text-[#4B5563] mb-2">
                                  Sumber pemakaian {row.name}:
                                </p>
                                <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-lg bg-white px-3">
                                  {row.menuBreakdown.map((m) => (
                                    <div
                                      key={m.menuName}
                                      className="py-2 flex items-center justify-between gap-3 text-[13px]"
                                    >
                                      <span className="text-[#111827] min-w-0 truncate">
                                        {m.menuName}{' '}
                                        <span className="text-[#6B7280] font-mono tabular-nums">
                                          ({formatQty(m.portions)} porsi)
                                        </span>
                                      </span>
                                      <span className="font-mono tabular-nums font-medium text-[#374151] shrink-0">
                                        {formatQty(m.qtyUsed)} {row.unit}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <>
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
        </>
      )}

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
