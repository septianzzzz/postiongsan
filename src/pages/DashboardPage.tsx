import { useMemo, useState } from 'react';
import type { MenuItem, Order, RouteKey } from '../types';
import { formatDateIndo, formatOrderType, formatRupiah, getTodayIso } from '../utils/format';

interface DashboardPageProps {
  orders: Order[];
  menuItems: MenuItem[];
  onNavigate: (route: RouteKey) => void;
  onOpenReceipt: (order: Order) => void;
  onOpenInvoice: (order: Order) => void;
}

interface HourlyPoint {
  hour: number;
  label: string;
  revenue: number;
  count: number;
}

const STATUS_TEXT_CLASS: Record<Order['status'], string> = {
  Selesai: 'text-[#15803D] font-medium',
  Diproses: 'text-[#B45309] font-medium',
  Menunggu: 'text-[#4B5563] font-medium',
  Dibatalkan: 'text-[#BE123C] font-medium',
};

function formatCompactRupiah(value: number): string {
  if (value === 0) return '0';
  if (value >= 1_000_000) {
    const num = value / 1_000_000;
    return `${Number.isInteger(num) ? num : num.toFixed(1)}jt`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}rb`;
  }
  return String(Math.round(value));
}

export function DashboardPage({
  orders,
  menuItems,
  onNavigate,
  onOpenReceipt,
  onOpenInvoice,
}: DashboardPageProps) {
  const today = getTodayIso();
  const [salesMetric, setSalesMetric] = useState<'revenue' | 'count'>('revenue');
  const [topMenuScope, setTopMenuScope] = useState<'today' | 'all'>('today');
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  const todayOrders = useMemo(
    () => orders.filter((o) => o.date === today),
    [orders, today],
  );
  const validTodayOrders = useMemo(
    () => todayOrders.filter((o) => o.status !== 'Dibatalkan'),
    [todayOrders],
  );

  const todayRevenue = validTodayOrders.reduce((s, o) => s + o.total, 0);
  const dineInCount = validTodayOrders.filter((o) => o.orderType === 'dine_in').length;
  const takeAwayCount = validTodayOrders.filter((o) => o.orderType === 'take_away').length;
  const totalPortionsToday = validTodayOrders.reduce(
    (sum, o) => sum + o.items.reduce((itemSum, i) => itemSum + i.qty, 0),
    0,
  );
  const activeMenuCount = menuItems.filter((m) => m.available).length;

  // Hourly sales chart data (08:00 to 20:00, extending if orders exist outside)
  const hourlyData = useMemo<HourlyPoint[]>(() => {
    const hours = validTodayOrders.map((o) => Number(o.time.split(':')[0])).filter((h) => !Number.isNaN(h));
    const minHour = Math.min(8, ...hours);
    const maxHour = Math.max(16, ...hours);

    const map = new Map<number, { revenue: number; count: number }>();
    for (let h = minHour; h <= maxHour; h++) {
      map.set(h, { revenue: 0, count: 0 });
    }
    for (const order of validTodayOrders) {
      const hour = Number(order.time.split(':')[0]);
      if (Number.isNaN(hour)) continue;
      const prev = map.get(hour) || { revenue: 0, count: 0 };
      map.set(hour, { revenue: prev.revenue + order.total, count: prev.count + 1 });
    }

    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([hour, data]) => ({
        hour,
        label: `${String(hour).padStart(2, '0')}:00`,
        revenue: data.revenue,
        count: data.count,
      }));
  }, [validTodayOrders]);

  const rawMax = Math.max(
    ...hourlyData.map((d) => (salesMetric === 'revenue' ? d.revenue : d.count)),
    0,
  );
  const chartMax = useMemo(() => {
    if (salesMetric === 'count') return Math.max(4, Math.ceil(rawMax / 2) * 2);
    if (rawMax <= 0) return 100000;
    const step = rawMax > 500000 ? 250000 : 50000;
    return Math.ceil(rawMax / step) * step;
  }, [rawMax, salesMetric]);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(chartMax * t));
  const activeHoverPoint = hourlyData.find((d) => d.hour === hoveredHour) || null;

  // Most ordered menus chart data
  const topMenus = useMemo(() => {
    const sourceOrders =
      topMenuScope === 'today'
        ? validTodayOrders
        : orders.filter((o) => o.status !== 'Dibatalkan');

    const map = new Map<string, { name: string; category: string; qty: number; revenue: number }>();
    for (const order of sourceOrders) {
      for (const item of order.items) {
        const key = item.menuItemId || item.name;
        const prev = map.get(key) || {
          name: item.name,
          category: item.categoryName || 'Umum',
          qty: 0,
          revenue: 0,
        };
        map.set(key, {
          ...prev,
          qty: prev.qty + item.qty,
          revenue: prev.revenue + item.price * item.qty,
        });
      }
    }

    return Array.from(map.values())
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 6);
  }, [orders, validTodayOrders, topMenuScope]);

  const maxTopQty = topMenus[0]?.qty || 1;
  const recentTodayOrders = todayOrders.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Intro Line */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-[20px] font-semibold text-[#111827] tracking-tight">
            Ringkasan Operasional Hari Ini
          </h2>
          <p className="text-[13.5px] text-[#6B7280] mt-0.5">{formatDateIndo(today)}</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('rekap-harian')}
          className="text-[13px] font-medium text-[#0F5132] hover:underline self-start sm:self-auto cursor-pointer"
        >
          Buka Rekap Harian
        </button>
      </div>

      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E7EC] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Penjualan Hari Ini</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {formatRupiah(todayRevenue)}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1 tabular-nums">
            {totalPortionsToday} porsi terjual
          </p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Transaksi Hari Ini</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {validTodayOrders.length}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1 tabular-nums">
            Rata-rata {formatRupiah(validTodayOrders.length ? todayRevenue / validTodayOrders.length : 0)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Dine In / Take Away</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {dineInCount} / {takeAwayCount}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">Komposisi jenis pesanan</p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Menu Tersedia</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {activeMenuCount}{' '}
            <span className="text-[14px] font-normal text-[#6B7280]">/ {menuItems.length}</span>
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">Siap dipesan di kasir</p>
        </div>
      </div>

      {/* Main Chart Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Card 1: Grafik Penjualan Hari Ini */}
        <section className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 flex flex-col min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="font-display text-[16px] font-semibold text-[#111827]">
                Grafik Penjualan Hari Ini
              </h3>
              <p className="text-[12.5px] text-[#6B7280] mt-0.5 tabular-nums">
                {activeHoverPoint
                  ? `Pukul ${activeHoverPoint.label} · ${formatRupiah(activeHoverPoint.revenue)} · ${activeHoverPoint.count} transaksi`
                  : 'Distribusi transaksi per jam pada hari ini'}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg self-start sm:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setSalesMetric('revenue')}
                className={`px-3 py-1.5 rounded-md text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  salesMetric === 'revenue'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Pendapatan
              </button>
              <button
                type="button"
                onClick={() => setSalesMetric('count')}
                className={`px-3 py-1.5 rounded-md text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  salesMetric === 'count'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Transaksi
              </button>
            </div>
          </div>

          <div className="flex-1 flex flex-col justify-end min-h-[260px]">
            {validTodayOrders.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
                <p className="text-[14px] font-medium text-[#111827]">
                  Belum ada penjualan hari ini
                </p>
                <p className="text-[13px] text-[#6B7280] mt-1">
                  Transaksi baru dari Point of Sale akan otomatis tampil di grafik ini.
                </p>
              </div>
            ) : (
              <div className="relative flex gap-3 h-[240px]">
                {/* Y-Axis Labels */}
                <div className="flex flex-col justify-between text-right pb-7 pr-1 shrink-0 w-12">
                  {[...yTicks].reverse().map((tick) => (
                    <span
                      key={tick}
                      className="text-[11px] font-mono tabular-nums text-[#6B7280] leading-none"
                    >
                      {salesMetric === 'revenue' ? formatCompactRupiah(tick) : tick}
                    </span>
                  ))}
                </div>

                {/* Plot Area */}
                <div className="relative flex-1 flex flex-col justify-end min-w-0">
                  {/* Horizontal Gridlines */}
                  <div className="absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between pointer-events-none">
                    {yTicks.map((tick) => (
                      <div key={tick} className="w-full border-t border-[#F2F4F7]" />
                    ))}
                  </div>

                  {/* Bars */}
                  <div className="relative z-10 flex items-end justify-between gap-2 sm:gap-3 h-full pb-7">
                    {hourlyData.map((point) => {
                      const val = salesMetric === 'revenue' ? point.revenue : point.count;
                      const pct = chartMax > 0 ? (val / chartMax) * 100 : 0;
                      const isHovered = hoveredHour === point.hour;
                      return (
                        <button
                          key={point.hour}
                          type="button"
                          onMouseEnter={() => setHoveredHour(point.hour)}
                          onMouseLeave={() => setHoveredHour(null)}
                          onFocus={() => setHoveredHour(point.hour)}
                          onBlur={() => setHoveredHour(null)}
                          aria-label={`Pukul ${point.label}: ${formatRupiah(point.revenue)}, ${point.count} transaksi`}
                          className="group flex-1 h-full flex flex-col justify-end items-center focus:outline-none cursor-pointer relative"
                        >
                          {isHovered && val > 0 && (
                            <div className="hidden sm:block absolute -top-2 -translate-y-full bg-[#111827] text-white text-[11px] font-mono tabular-nums px-2 py-1 rounded-md whitespace-nowrap pointer-events-none shadow-sm">
                              {salesMetric === 'revenue'
                                ? formatCompactRupiah(val)
                                : `${val} trx`}
                            </div>
                          )}
                          <div
                            className={`w-full max-w-[40px] rounded-t-md transition-colors duration-150 ${
                              val === 0
                                ? 'bg-[#F2F4F7] h-[3px]'
                                : isHovered
                                ? 'bg-[#0B3E26]'
                                : 'bg-[#0F5132]'
                            }`}
                            style={val > 0 ? { height: `${Math.max(4, pct)}%` } : undefined}
                          />
                        </button>
                      );
                    })}
                  </div>

                  {/* X-Axis Labels */}
                  <div className="absolute inset-x-0 bottom-0 h-6 flex items-center justify-between gap-2 sm:gap-3">
                    {hourlyData.map((point) => (
                      <span
                        key={point.hour}
                        className="flex-1 text-center text-[11px] font-mono tabular-nums text-[#6B7280] truncate"
                      >
                        {String(point.hour).padStart(2, '0')}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Card 2: Grafik Menu Paling Banyak Dipesan */}
        <section className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 flex flex-col min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="font-display text-[16px] font-semibold text-[#111827]">
                Menu Paling Banyak Dipesan
              </h3>
              <p className="text-[12.5px] text-[#6B7280] mt-0.5">
                Peringkat berdasarkan jumlah porsi
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg self-start sm:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setTopMenuScope('today')}
                className={`px-3 py-1.5 rounded-md text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  topMenuScope === 'today'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => setTopMenuScope('all')}
                className={`px-3 py-1.5 rounded-md text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  topMenuScope === 'all'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Semua
              </button>
            </div>
          </div>

          {topMenus.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
              <p className="text-[14px] font-medium text-[#111827]">Belum ada data menu</p>
              <p className="text-[13px] text-[#6B7280] mt-1">
                Pesanan yang masuk akan otomatis memperbarui peringkat menu terlaris.
              </p>
            </div>
          ) : (
            <div className="space-y-4 flex-1">
              {topMenus.map((item, idx) => {
                const widthPct = Math.max(8, Math.round((item.qty / maxTopQty) * 100));
                return (
                  <div key={`${item.name}-${idx}`} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-[#111827] truncate">
                          <span className="font-mono text-[12px] text-[#6B7280] mr-2">
                            {idx + 1}.
                          </span>
                          {item.name}
                        </p>
                        <p className="text-[11.5px] text-[#6B7280] ml-5">
                          {item.category} · {formatRupiah(item.revenue)}
                        </p>
                      </div>
                      <span className="font-mono text-[13px] font-semibold tabular-nums text-[#0F5132] shrink-0">
                        {item.qty} porsi
                      </span>
                    </div>
                    <div className="ml-5 h-2 rounded-full bg-[#F2F4F7] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          idx === 0 ? 'bg-[#0F5132]' : idx === 1 ? 'bg-[#2C6B4D]' : 'bg-[#64947C]'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recent Transactions Today */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
          <h3 className="font-display text-[15.5px] font-semibold text-[#111827]">
            Transaksi Terbaru Hari Ini
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('rekap-pesanan')}
            className="text-[13px] font-medium text-[#0F5132] hover:underline whitespace-nowrap cursor-pointer"
          >
            Lihat Semua Pesanan
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                <th className="py-3 px-5">Kode</th>
                <th className="py-3 px-4">Jam</th>
                <th className="py-3 px-4">Pelanggan</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
              {recentTodayOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-5 text-center text-[#6B7280]">
                    Belum ada transaksi hari ini.
                  </td>
                </tr>
              ) : (
                recentTodayOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#F8F9FA]">
                    <td className="py-3 px-5 font-mono tabular-nums font-medium text-[#111827]">
                      {order.code}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-[#4B5563]">{order.time}</td>
                    <td className="py-3 px-4 text-[#111827]">{order.customerName}</td>
                    <td className="py-3 px-4 text-[#4B5563]">{formatOrderType(order.orderType)}</td>
                    <td className={`py-3 px-4 ${STATUS_TEXT_CLASS[order.status]}`}>
                      {order.status}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#111827]">
                      {formatRupiah(order.total)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(order)}
                          className="text-[13px] font-medium text-[#0F5132] hover:underline cursor-pointer"
                        >
                          Struk
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(order)}
                          className="text-[13px] font-medium text-[#4B5563] hover:text-[#111827] hover:underline cursor-pointer"
                        >
                          Invoice
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
