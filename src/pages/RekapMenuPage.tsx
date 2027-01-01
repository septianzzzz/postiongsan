import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { Category, GlobalSettings, MenuItem, Order } from '../types';
import {
  downloadCsv,
  formatRupiah,
  formatShortDate,
  getTodayIso,
  shiftIsoDate,
} from '../utils/format';
import {
  formatTxFilterLabel,
  matchesTxFilter,
  type RekapMenuTxFilter,
} from '../utils/orderFilters';
import { downloadRekapMenuPdf, type RekapMenuPdfRow } from '../utils/rekapPdf';

interface RekapMenuPageProps {
  orders: Order[];
  menuItems: MenuItem[];
  categories: Category[];
  settings: GlobalSettings;
}

type SortKey = 'revenue' | 'qty' | 'name';

interface AggregatedMenuRow extends RekapMenuPdfRow {
  key: string;
  sharePercent: number;
}

export function RekapMenuPage({
  orders,
  menuItems,
  categories,
  settings,
}: RekapMenuPageProps) {
  const today = getTodayIso();
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [txFilter, setTxFilter] = useState<RekapMenuTxFilter>('semua');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('revenue');

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );

  const categoryNameById = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const menuById = useMemo(
    () => new Map(menuItems.map((m) => [m.id, m])),
    [menuItems],
  );

  const menuByName = useMemo(
    () => new Map(menuItems.map((m) => [m.name.trim().toLowerCase(), m])),
    [menuItems],
  );

  const matchedOrders = useMemo(() => {
    return orders.filter((order) => {
      if (order.status === 'Dibatalkan') return false;
      if (startDate && order.date < startDate) return false;
      if (endDate && order.date > endDate) return false;
      if (!matchesTxFilter(order, txFilter, settings)) return false;
      return true;
    });
  }, [orders, startDate, endDate, txFilter, settings]);

  const { rows, allCategoryNames, totalRevenue, totalQty, coveredOrderCount } = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        code: string;
        name: string;
        categoryName: string;
        qty: number;
        revenue: number;
        orderIds: Set<string>;
      }
    >();
    const foundCategories = new Set<string>();
    const coveredOrders = new Set<string>();

    for (const order of matchedOrders) {
      for (const item of order.items) {
        if (
          item.itemType === 'paket' ||
          Boolean(item.packageId) ||
          item.categoryName?.trim().toLowerCase() === 'paket'
        ) {
          continue;
        }
        const master =
          menuById.get(item.menuItemId) || menuByName.get(item.name.trim().toLowerCase());
        const resolvedCategory =
          (master?.categoryId && categoryNameById[master.categoryId]) ||
          item.categoryName?.trim() ||
          'Umum';

        foundCategories.add(resolvedCategory);

        if (categoryFilter !== 'all' && resolvedCategory !== categoryFilter) {
          continue;
        }

        const key = master?.id || `item:${item.name.trim().toLowerCase()}`;
        const existing = map.get(key);
        const lineRevenue = item.price * item.qty;

        if (existing) {
          existing.qty += item.qty;
          existing.revenue += lineRevenue;
          existing.orderIds.add(order.id);
        } else {
          map.set(key, {
            key,
            code: master?.code || '-',
            name: master?.name || item.name,
            categoryName: resolvedCategory,
            qty: item.qty,
            revenue: lineRevenue,
            orderIds: new Set([order.id]),
          });
        }
        coveredOrders.add(order.id);
      }
    }

    const q = search.trim().toLowerCase();
    const filteredList = Array.from(map.values()).filter((entry) => {
      if (!q) return true;
      return `${entry.code} ${entry.name} ${entry.categoryName}`.toLowerCase().includes(q);
    });

    const sumRevenue = filteredList.reduce((s, r) => s + r.revenue, 0);
    const sumQty = filteredList.reduce((s, r) => s + r.qty, 0);

    const enriched: AggregatedMenuRow[] = filteredList.map((entry) => ({
      key: entry.key,
      code: entry.code,
      name: entry.name,
      categoryName: entry.categoryName,
      unitPrice: entry.qty > 0 ? Math.round(entry.revenue / entry.qty) : 0,
      qty: entry.qty,
      orderCount: entry.orderIds.size,
      revenue: entry.revenue,
      sharePercent: sumRevenue > 0 ? (entry.revenue / sumRevenue) * 100 : 0,
    }));

    enriched.sort((a, b) => {
      if (sortBy === 'qty') return b.qty - a.qty || b.revenue - a.revenue;
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'id');
      return b.revenue - a.revenue || b.qty - a.qty;
    });

    const categoryOptions = Array.from(
      new Set([...sortedCategories.map((c) => c.name), ...Array.from(foundCategories)]),
    );

    return {
      rows: enriched,
      allCategoryNames: categoryOptions,
      totalRevenue: sumRevenue,
      totalQty: sumQty,
      coveredOrderCount: coveredOrders.size,
    };
  }, [
    matchedOrders,
    menuById,
    menuByName,
    categoryNameById,
    categoryFilter,
    search,
    sortBy,
    sortedCategories,
  ]);

  const dateLabel = useMemo(() => {
    if (startDate && endDate) {
      return startDate === endDate
        ? formatShortDate(startDate)
        : `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`;
    }
    if (startDate) return `Mulai ${formatShortDate(startDate)}`;
    if (endDate) return `Sampai ${formatShortDate(endDate)}`;
    return 'Semua Tanggal';
  }, [startDate, endDate]);

  const filterSummary = useMemo(() => {
    const parts = [
      `Tanggal: ${dateLabel}`,
      `Transaksi: ${formatTxFilterLabel(txFilter)}`,
      `Kategori: ${categoryFilter === 'all' ? 'Semua Kategori' : categoryFilter}`,
    ];
    if (search.trim()) parts.push(`Pencarian: "${search.trim()}"`);
    return parts.join(' · ');
  }, [dateLabel, txFilter, categoryFilter, search]);

  const filenameBase = useMemo(() => {
    const datePart =
      startDate && endDate
        ? startDate === endDate
          ? startDate
          : `${startDate}_${endDate}`
        : startDate || endDate || 'semua';
    const txPart = txFilter;
    const catPart =
      categoryFilter === 'all'
        ? 'semua-kategori'
        : categoryFilter.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return `rekap-menu-makanan-${datePart}-${txPart}-${catPart}`;
  }, [startDate, endDate, txFilter, categoryFilter]);

  const applyPreset = (preset: 'all' | 'today' | '7d' | 'month') => {
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
      return;
    }
    if (preset === 'today') {
      setStartDate(today);
      setEndDate(today);
      return;
    }
    if (preset === '7d') {
      setStartDate(shiftIsoDate(today, -6));
      setEndDate(today);
      return;
    }
    const [y, m] = today.split('-');
    setStartDate(`${y}-${m}-01`);
    setEndDate(today);
  };

  const isPresetActive = (preset: 'all' | 'today' | '7d' | 'month') => {
    if (preset === 'all') return !startDate && !endDate;
    if (preset === 'today') return startDate === today && endDate === today;
    if (preset === '7d') return startDate === shiftIsoDate(today, -6) && endDate === today;
    const [y, m] = today.split('-');
    return startDate === `${y}-${m}-01` && endDate === today;
  };

  const handleExportCsv = () => {
    downloadCsv(
      `${filenameBase}.csv`,
      [
        'Kode Menu',
        'Nama Menu',
        'Kategori',
        'Harga Satuan',
        'Qty Terjual',
        'Jumlah Transaksi',
        'Total Penjualan',
        'Kontribusi (%)',
      ],
      rows.map((r) => [
        r.code,
        r.name,
        r.categoryName,
        r.unitPrice,
        r.qty,
        r.orderCount,
        r.revenue,
        r.sharePercent.toFixed(1),
      ]),
    );
  };

  const handleExportPdf = () => {
    downloadRekapMenuPdf({
      rows,
      totalOrders: coveredOrderCount,
      filterInfo: filterSummary,
      filenameSlug: filenameBase,
      settings,
    });
  };

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg self-start">
            {(
              [
                ['all', 'Semua Tanggal'],
                ['today', 'Hari Ini'],
                ['7d', '7 Hari'],
                ['month', 'Bulan Ini'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`px-3 py-1.5 rounded-md text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isPresetActive(key)
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 self-start lg:self-auto">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] disabled:opacity-50 text-[13px] font-medium text-[#111827] whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-50 text-[13px] font-medium text-white whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh PDF</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-2">
            <label
              htmlFor="rekap-menu-start"
              className="block text-[12px] font-medium text-[#4B5563] mb-1"
            >
              Dari Tanggal
            </label>
            <input
              id="rekap-menu-start"
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] tabular-nums text-[#111827] focus:border-[#0F5132] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="rekap-menu-end"
              className="block text-[12px] font-medium text-[#4B5563] mb-1"
            >
              Sampai Tanggal
            </label>
            <input
              id="rekap-menu-end"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] tabular-nums text-[#111827] focus:border-[#0F5132] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="rekap-menu-tx"
              className="block text-[12px] font-medium text-[#4B5563] mb-1"
            >
              Jenis Transaksi
            </label>
            <select
              id="rekap-menu-tx"
              value={txFilter}
              onChange={(e) => setTxFilter(e.target.value as RekapMenuTxFilter)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="semua">Semua</option>
              <option value="harian">Harian (POS)</option>
              <option value="event">Event</option>
              <option value="pesanan">Pesanan</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="rekap-menu-category"
              className="block text-[12px] font-medium text-[#4B5563] mb-1"
            >
              Kategori Menu
            </label>
            <select
              id="rekap-menu-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="all">Semua Kategori</option>
              {allCategoryNames.map((catName) => (
                <option key={catName} value={catName}>
                  {catName}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="rekap-menu-sort"
              className="block text-[12px] font-medium text-[#4B5563] mb-1"
            >
              Urutkan
            </label>
            <select
              id="rekap-menu-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="revenue">Penjualan Tertinggi</option>
              <option value="qty">Porsi Terbanyak</option>
              <option value="name">Nama Menu (A–Z)</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="rekap-menu-search"
              className="block text-[12px] font-medium text-[#4B5563] mb-1"
            >
              Cari Menu
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="rekap-menu-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nama / kode..."
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E7EC] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Total Pendapatan Menu</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {formatRupiah(totalRevenue)}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">Transaksi non-batal</p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Total Porsi Terjual</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {totalQty}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">Akumulasi kuantitas item</p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Varian Menu Terjual</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {rows.length}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">
            {categoryFilter === 'all' ? 'Semua kategori' : categoryFilter}
          </p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Transaksi Tercakup</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {coveredOrderCount}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">{formatTxFilterLabel(txFilter)}</p>
        </div>
      </div>

      {/* Menu Sales Ledger Table */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[15.5px] font-semibold text-[#111827]">
              Rincian Penjualan Menu Makanan
            </h2>
            <p className="text-[12.5px] text-[#6B7280] mt-0.5">{filterSummary}</p>
          </div>
          <span className="text-[13px] text-[#4B5563] tabular-nums">
            {rows.length} menu ditampilkan
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                <th className="py-3 px-5 w-12">No</th>
                <th className="py-3 px-4">Kode</th>
                <th className="py-3 px-4">Nama Menu</th>
                <th className="py-3 px-4">Kategori</th>
                <th className="py-3 px-4 text-right">Harga Satuan</th>
                <th className="py-3 px-4 text-right">Qty Terjual</th>
                <th className="py-3 px-4 text-right">Transaksi</th>
                <th className="py-3 px-4 text-right">Total Penjualan</th>
                <th className="py-3 px-5 text-right w-24">Porsi %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 px-5 text-center text-[#6B7280]">
                    Tidak ada data penjualan menu makanan yang sesuai dengan filter yang dipilih.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={row.key} className="hover:bg-[#F8F9FA] transition-colors">
                    <td className="py-3.5 px-5 font-mono tabular-nums text-[#6B7280]">
                      {idx + 1}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums font-medium text-[#111827]">
                      {row.code}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#111827]">{row.name}</td>
                    <td className="py-3.5 px-4 text-[#4B5563]">{row.categoryName}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4B5563]">
                      {formatRupiah(row.unitPrice)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#111827]">
                      {row.qty}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4B5563]">
                      {row.orderCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0F5132]">
                      {formatRupiah(row.revenue)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#4B5563]">
                      {row.sharePercent.toFixed(1)}%
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="border-t border-[#E4E7EC] bg-[#F8F9FA] text-[13.5px] font-semibold text-[#111827]">
                  <td colSpan={5} className="py-3 px-5">
                    Total Keseluruhan
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{totalQty}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {coveredOrderCount}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0F5132]">
                    {formatRupiah(totalRevenue)}
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums">100.0%</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </div>
  );
}
