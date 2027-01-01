import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import type { GlobalSettings, Order, OrderType } from '../types';
import {
  downloadCsv,
  formatDateIndo,
  formatOrderType,
  formatRupiah,
  getTodayIso,
  shiftIsoDate,
} from '../utils/format';
import { downloadRekapHarianPdf } from '../utils/rekapPdf';

interface RekapHarianPageProps {
  orders: Order[];
  settings?: GlobalSettings;
  onOpenReceipt: (order: Order) => void;
  onOpenInvoice: (order: Order) => void;
}

const STATUS_TEXT_CLASS: Record<Order['status'], string> = {
  Selesai: 'text-[#15803D] font-medium',
  Diproses: 'text-[#B45309] font-medium',
  Menunggu: 'text-[#4B5563] font-medium',
  Dibatalkan: 'text-[#BE123C] font-medium',
};

export function RekapHarianPage({
  orders,
  settings,
  onOpenReceipt,
  onOpenInvoice,
}: RekapHarianPageProps) {
  const [selectedDate, setSelectedDate] = useState(getTodayIso());
  const [typeFilter, setTypeFilter] = useState<'all' | OrderType>('all');

  const dayOrders = useMemo(
    () => orders.filter((o) => o.date === selectedDate),
    [orders, selectedDate],
  );

  const visibleOrders = useMemo(
    () => dayOrders.filter((o) => (typeFilter === 'all' ? true : o.orderType === typeFilter)),
    [dayOrders, typeFilter],
  );

  const validDayOrders = useMemo(
    () => dayOrders.filter((o) => o.status !== 'Dibatalkan'),
    [dayOrders],
  );

  const totalRevenue = validDayOrders.reduce((sum, o) => sum + o.total, 0);
  const dineInCount = validDayOrders.filter((o) => o.orderType === 'dine_in').length;
  const takeAwayCount = validDayOrders.filter((o) => o.orderType === 'take_away').length;
  const avgOrder = validDayOrders.length > 0 ? totalRevenue / validDayOrders.length : 0;

  const paymentBreakdown = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const order of validDayOrders) {
      const prev = map.get(order.paymentMethod) || { count: 0, total: 0 };
      map.set(order.paymentMethod, { count: prev.count + 1, total: prev.total + order.total });
    }
    return Array.from(map.entries())
      .map(([method, data]) => ({ method, ...data }))
      .sort((a, b) => b.total - a.total);
  }, [validDayOrders]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { qty: number; total: number }>();
    for (const order of validDayOrders) {
      for (const item of order.items) {
        const key = item.categoryName || 'Umum';
        const prev = map.get(key) || { qty: 0, total: 0 };
        map.set(key, { qty: prev.qty + item.qty, total: prev.total + item.price * item.qty });
      }
    }
    return Array.from(map.entries())
      .map(([category, data]) => ({ category, ...data }))
      .sort((a, b) => b.total - a.total);
  }, [validDayOrders]);

  const maxPayment = paymentBreakdown[0]?.total || 1;
  const maxCategory = categoryBreakdown[0]?.total || 1;

  const handleExportCsv = () => {
    downloadCsv(
      `rekap-harian-${selectedDate}.csv`,
      ['Kode', 'Jam', 'Pelanggan', 'Jenis Pesanan', 'Pembayaran', 'Status', 'Total'],
      visibleOrders.map((o) => [
        o.code,
        o.time,
        o.customerName,
        formatOrderType(o.orderType),
        o.paymentMethod,
        o.status,
        o.total,
      ]),
    );
  };

  const handleExportPdf = () => {
    downloadRekapHarianPdf({
      date: selectedDate,
      orders: visibleOrders,
      settings,
    });
  };

  return (
    <div className="space-y-6">
      {/* Toolbar Date Picker */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
            aria-label="Hari sebelumnya"
            className="w-9 h-9 rounded-lg border border-[#E4E7EC] flex items-center justify-center text-[#4B5563] hover:bg-[#F2F4F7] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="h-9 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] font-medium tabular-nums text-[#111827] focus:border-[#0F5132] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
            aria-label="Hari berikutnya"
            className="w-9 h-9 rounded-lg border border-[#E4E7EC] flex items-center justify-center text-[#4B5563] hover:bg-[#F2F4F7] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(getTodayIso())}
            className="ml-1 px-3 h-9 rounded-lg text-[13px] font-medium text-[#0F5132] hover:bg-[#EBF3EE] transition-colors whitespace-nowrap cursor-pointer"
          >
            Hari Ini
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
          <p className="text-[13.5px] text-[#4B5563] hidden md:block">{formatDateIndo(selectedDate)}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={visibleOrders.length === 0}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] disabled:opacity-50 text-[13px] font-medium text-[#111827] whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={visibleOrders.length === 0}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-50 text-[13px] font-medium text-white whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E7EC] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Total Pendapatan</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {formatRupiah(totalRevenue)}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">Transaksi non-batal</p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Jumlah Transaksi</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {validDayOrders.length}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">
            {dayOrders.length - validDayOrders.length} dibatalkan
          </p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Dine In / Take Away</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {dineInCount} / {takeAwayCount}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">Perbandingan jenis pesanan</p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Rata-rata Transaksi</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {formatRupiah(avgOrder)}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">Nilai bersih per struk</p>
        </div>
      </div>

      {/* Proportional Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6">
          <h2 className="font-display text-[15.5px] font-semibold text-[#111827]">
            Ringkasan Metode Pembayaran
          </h2>
          {paymentBreakdown.length === 0 ? (
            <p className="text-[13.5px] text-[#6B7280] mt-4">
              Belum ada transaksi pada tanggal ini.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {paymentBreakdown.map((row) => (
                <div key={row.method} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[13px] gap-4">
                    <span className="font-medium text-[#111827]">
                      {row.method}{' '}
                      <span className="text-[#6B7280] font-normal tabular-nums">
                        · {row.count} transaksi
                      </span>
                    </span>
                    <span className="font-mono tabular-nums font-medium text-[#111827]">
                      {formatRupiah(row.total)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F2F4F7] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0F5132]"
                      style={{ width: `${Math.max(4, Math.round((row.total / maxPayment) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6">
          <h2 className="font-display text-[15.5px] font-semibold text-[#111827]">
            Penjualan per Kategori Menu
          </h2>
          {categoryBreakdown.length === 0 ? (
            <p className="text-[13.5px] text-[#6B7280] mt-4">
              Belum ada item terjual pada tanggal ini.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {categoryBreakdown.map((row) => (
                <div key={row.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[13px] gap-4">
                    <span className="font-medium text-[#111827]">
                      {row.category}{' '}
                      <span className="text-[#6B7280] font-normal tabular-nums">
                        · {row.qty} porsi
                      </span>
                    </span>
                    <span className="font-mono tabular-nums font-medium text-[#111827]">
                      {formatRupiah(row.total)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F2F4F7] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#3A6B52]"
                      style={{ width: `${Math.max(4, Math.round((row.total / maxCategory) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Daily Transaction Table */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-[15.5px] font-semibold text-[#111827]">
            Daftar Transaksi Harian
          </h2>
          <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg self-start sm:self-auto">
            {([
              ['all', 'Semua'],
              ['dine_in', 'Dine In'],
              ['take_away', 'Take Away'],
              ['antar', 'Antar'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setTypeFilter(value)}
                className={`px-3 py-1.5 rounded-md text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  typeFilter === value
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                <th className="py-3 px-5">Kode</th>
                <th className="py-3 px-4">Jam</th>
                <th className="py-3 px-4">Pelanggan</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4">Pembayaran</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Total</th>
                <th className="py-3 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
              {visibleOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 px-5 text-center text-[#6B7280]">
                    Tidak ada transaksi tercatat untuk filter dan tanggal ini.
                  </td>
                </tr>
              ) : (
                visibleOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#F8F9FA] transition-colors">
                    <td className="py-3 px-5 font-mono tabular-nums font-medium text-[#111827]">
                      {order.code}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-[#4B5563]">{order.time}</td>
                    <td className="py-3 px-4 text-[#111827]">{order.customerName}</td>
                    <td className="py-3 px-4 text-[#4B5563]">{formatOrderType(order.orderType)}</td>
                    <td className="py-3 px-4 text-[#4B5563]">{order.paymentMethod}</td>
                    <td className={`py-3 px-4 ${STATUS_TEXT_CLASS[order.status]}`}>
                      {order.status}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums font-medium text-[#111827]">
                      {formatRupiah(order.total)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(order)}
                          className="text-[13px] font-medium text-[#0F5132] hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Struk
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(order)}
                          className="text-[13px] font-medium text-[#4B5563] hover:text-[#111827] hover:underline whitespace-nowrap cursor-pointer"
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
