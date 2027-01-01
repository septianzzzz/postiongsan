import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { GlobalSettings, Order, PackageRecord } from '../types';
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
import { downloadRekapPaketPdf, type RekapPaketPdfRow } from '../utils/rekapPdf';

interface RekapPaketPageProps {
  orders: Order[];
  packages: PackageRecord[];
  settings: GlobalSettings;
}

type SortKey = 'revenue' | 'qty' | 'totalPax' | 'pax' | 'name';

interface AggregatedPaketRow extends RekapPaketPdfRow {
  key: string;
  sharePercent: number;
}

export function RekapPaketPage({ orders, packages, settings }: RekapPaketPageProps) {
  const today = getTodayIso();
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [txFilter, setTxFilter] = useState<RekapMenuTxFilter>('semua');
  const [paxFilter, setPaxFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('revenue');

  const packageById = useMemo(
    () => new Map(packages.map((p) => [p.id, p])),
    [packages],
  );

  const packageByName = useMemo(
    () => new Map(packages.map((p) => [p.name.trim().toLowerCase(), p])),
    [packages],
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

  const { rows, paxOptions, totalRevenue, totalQty, totalPeople, coveredOrderCount } = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        code: string;
        name: string;
        pax: number;
        contents: string;
        qty: number;
        totalPax: number;
        revenue: number;
        orderIds: Set<string>;
      }
    >();
    const foundPax = new Set<number>(packages.map((p) => Math.max(1, p.pax || 1)));
    const coveredOrders = new Set<string>();

    for (const order of matchedOrders) {
      for (const item of order.items) {
        const master =
          (item.packageId ? packageById.get(item.packageId) : undefined) ||
          packageById.get(item.menuItemId) ||
          (item.itemType === 'paket'
            ? packageByName.get(item.name.trim().toLowerCase())
            : undefined);

        const isPackageItem =
          item.itemType === 'paket' ||
          Boolean(item.packageId) ||
          packageById.has(item.menuItemId) ||
          item.categoryName?.trim().toLowerCase() === 'paket';

        if (!isPackageItem) continue;

        const resolvedPax = Math.max(
          1,
          Math.round(Number(item.packagePax || master?.pax || 1)),
        );
        foundPax.add(resolvedPax);

        if (paxFilter !== 'all' && String(resolvedPax) !== paxFilter) {
          continue;
        }

        const key = `${master?.id || item.packageId || `paket:${item.name.trim().toLowerCase()}`}:${resolvedPax}`;
        const contentsText =
          master && master.items.length > 0
            ? master.items.map((it) => `${it.qty}× ${it.name}`).join(', ')
            : master?.description || '-';

        const existing = map.get(key);
        const lineRevenue = item.price * item.qty;
        const linePeople = resolvedPax * item.qty;

        if (existing) {
          existing.qty += item.qty;
          existing.totalPax += linePeople;
          existing.revenue += lineRevenue;
          existing.orderIds.add(order.id);
        } else {
          map.set(key, {
            key,
            code: master?.code || '-',
            name: master?.name || item.name,
            pax: resolvedPax,
            contents: contentsText,
            qty: item.qty,
            totalPax: linePeople,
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
      return `${entry.code} ${entry.name} ${entry.pax} orang pax ${entry.contents}`
        .toLowerCase()
        .includes(q);
    });

    const sumRevenue = filteredList.reduce((s, r) => s + r.revenue, 0);
    const sumQty = filteredList.reduce((s, r) => s + r.qty, 0);
    const sumPeople = filteredList.reduce((s, r) => s + r.totalPax, 0);

    const enriched: AggregatedPaketRow[] = filteredList.map((entry) => ({
      key: entry.key,
      code: entry.code,
      name: entry.name,
      pax: entry.pax,
      contents: entry.contents,
      unitPrice: entry.qty > 0 ? Math.round(entry.revenue / entry.qty) : 0,
      qty: entry.qty,
      totalPax: entry.totalPax,
      orderCount: entry.orderIds.size,
      revenue: entry.revenue,
      sharePercent: sumRevenue > 0 ? (entry.revenue / sumRevenue) * 100 : 0,
    }));

    enriched.sort((a, b) => {
      if (sortBy === 'qty') return b.qty - a.qty || b.revenue - a.revenue;
      if (sortBy === 'totalPax') return b.totalPax - a.totalPax || b.revenue - a.revenue;
      if (sortBy === 'pax') return b.pax - a.pax || a.name.localeCompare(b.name, 'id');
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'id');
      return b.revenue - a.revenue || b.qty - a.qty;
    });

    return {
      rows: enriched,
      paxOptions: Array.from(foundPax).sort((a, b) => a - b),
      totalRevenue: sumRevenue,
      totalQty: sumQty,
      totalPeople: sumPeople,
      coveredOrderCount: coveredOrders.size,
    };
  }, [matchedOrders, packages, packageById, packageByName, paxFilter, search, sortBy]);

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
      `Kapasitas: ${paxFilter === 'all' ? 'Semua Kapasitas' : `${paxFilter} Orang`}`,
    ];
    if (search.trim()) parts.push(`Pencarian: "${search.trim()}"`);
    return parts.join(' · ');
  }, [dateLabel, txFilter, paxFilter, search]);

  const filenameBase = useMemo(() => {
    const datePart =
      startDate && endDate
        ? startDate === endDate
          ? startDate
          : `${startDate}_${endDate}`
        : startDate || endDate || 'semua';
    const paxPart = paxFilter === 'all' ? 'semua-pax' : `${paxFilter}-orang`;
    return `rekap-paket-${datePart}-${txFilter}-${paxPart}`;
  }, [startDate, endDate, txFilter, paxFilter]);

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
        'Kode Paket',
        'Nama Paket',
        'Kapasitas (Orang)',
        'Isi / Keterangan',
        'Harga per Orang',
        'Harga Paket',
        'Qty Paket Terjual',
        'Total Orang (Pax)',
        'Jumlah Transaksi',
        'Total Penjualan',
        'Kontribusi (%)',
      ],
      rows.map((r) => [
        r.code,
        r.name,
        r.pax,
        r.contents,
        Math.round(r.unitPrice / Math.max(1, r.pax)),
        r.unitPrice,
        r.qty,
        r.totalPax,
        r.orderCount,
        r.revenue,
        r.sharePercent.toFixed(1),
      ]),
    );
  };

  const handleExportPdf = () => {
    downloadRekapPaketPdf({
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
              htmlFor="rekap-paket-start"
              className="block text-[12px] font-medium text-[#4B5563] mb-1"
            >
              Dari Tanggal
            </label>
            <input
              id="rekap-paket-start"
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] tabular-nums text-[#111827] focus:border-[#0F5132] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="rekap-paket-end"
              className="block text-[12px] font-medium text-[#4B5563] mb-1"
            >
              Sampai Tanggal
            </label>
            <input
              id="rekap-paket-end"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] tabular-nums text-[#111827] focus:border-[#0F5132] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="rekap-paket-tx"
              className="block text-[12px] font-medium text-[#4B5563] mb-1"
            >
              Jenis Transaksi
            </label>
            <select
              id="rekap-paket-tx"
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
              htmlFor="rekap-paket-pax"
              className="block text-[12px] font-medium text-[#4B5563] mb-1"
            >
              Kapasitas (Orang)
            </label>
            <select
              id="rekap-paket-pax"
              value={paxFilter}
              onChange={(e) => setPaxFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="all">Semua Kapasitas</option>
              {paxOptions.map((pax) => (
                <option key={pax} value={String(pax)}>
                  Untuk {pax} Orang
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="rekap-paket-sort"
              className="block text-[12px] font-medium text-[#4B5563] mb-1"
            >
              Urutkan
            </label>
            <select
              id="rekap-paket-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="revenue">Penjualan Tertinggi</option>
              <option value="qty">Paket Terbanyak</option>
              <option value="totalPax">Total Orang Terbanyak</option>
              <option value="pax">Kapasitas Terbesar</option>
              <option value="name">Nama Paket (A–Z)</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="rekap-paket-search"
              className="block text-[12px] font-medium text-[#4B5563] mb-1"
            >
              Cari Paket
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="rekap-paket-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nama / kapasitas..."
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E7EC] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Total Pendapatan Paket</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {formatRupiah(totalRevenue)}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">Transaksi non-batal</p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Total Paket Terjual</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {totalQty}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">{rows.length} varian paket terjual</p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Total Kapasitas (Orang)</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#0F5132] mt-1.5">
            {totalPeople} org
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">Akumulasi jumlah orang (pax)</p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Transaksi Tercakup</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {coveredOrderCount}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">{formatTxFilterLabel(txFilter)}</p>
        </div>
      </div>

      {/* Package Sales Ledger Table */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[15.5px] font-semibold text-[#111827]">
              Rincian Penjualan Paket Makanan
            </h2>
            <p className="text-[12.5px] text-[#6B7280] mt-0.5">{filterSummary}</p>
          </div>
          <span className="text-[13px] text-[#4B5563] tabular-nums">
            {rows.length} paket ditampilkan
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                <th className="py-3 px-5 w-12">No</th>
                <th className="py-3 px-4">Kode</th>
                <th className="py-3 px-4">Nama Paket</th>
                <th className="py-3 px-4">Kapasitas</th>
                <th className="py-3 px-4">Isi / Keterangan</th>
                <th className="py-3 px-4 text-right">Harga Paket</th>
                <th className="py-3 px-4 text-right">Qty Paket</th>
                <th className="py-3 px-4 text-right">Total Orang</th>
                <th className="py-3 px-4 text-right">Total Penjualan</th>
                <th className="py-3 px-5 text-right w-24">Porsi %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 px-5 text-center text-[#6B7280]">
                    Tidak ada data penjualan paket makanan yang sesuai dengan filter yang dipilih.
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
                    <td className="py-3.5 px-4 font-mono tabular-nums text-[#0F5132] font-semibold whitespace-nowrap">
                      {row.pax} orang
                    </td>
                    <td className="py-3.5 px-4 text-[#4B5563] max-w-[240px]">
                      <p className="truncate" title={row.contents}>
                        {row.contents}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4B5563]">
                      {formatRupiah(row.unitPrice)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#111827]">
                      {row.qty}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#111827] whitespace-nowrap">
                      {row.totalPax} org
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
                  <td colSpan={6} className="py-3 px-5">
                    Total Keseluruhan
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{totalQty}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {totalPeople} org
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
