import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { EventRecord, GlobalSettings, Order, OrderStatus, OrderType } from '../types';
import { downloadCsv, formatOrderType, formatRupiah, formatShortDate } from '../utils/format';
import { useDialog } from '../components/ConfirmDialog';
import { downloadRekapPesananPdf } from '../utils/rekapPdf';
import { isPosTransaction } from '../utils/orderFilters';

interface RekapPesananPageProps {
  orders: Order[];
  events: EventRecord[];
  settings: GlobalSettings;
  onUpdateStatus: (orderId: string, status: OrderStatus) => void;
  onOpenReceipt: (order: Order) => void;
  onOpenInvoice: (order: Order) => void;
}

const STATUS_SELECT_CLASS: Record<OrderStatus, string> = {
  Selesai: 'text-[#15803D] font-medium',
  Diproses: 'text-[#B45309] font-medium',
  Menunggu: 'text-[#4B5563] font-medium',
  Dibatalkan: 'text-[#BE123C] font-medium',
};

export function RekapPesananPage({
  orders,
  events,
  settings,
  onUpdateStatus,
  onOpenReceipt,
  onOpenInvoice,
}: RekapPesananPageProps) {
  const { confirm } = useDialog();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | OrderType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [eventFilter, setEventFilter] = useState<string>('all');

  const eventMap = useMemo(
    () => Object.fromEntries(events.map((e) => [e.id, e.name])),
    [events],
  );

  const nonPosOrders = useMemo(
    () => orders.filter((order) => !isPosTransaction(order, settings)),
    [orders, settings],
  );

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return nonPosOrders.filter((order) => {
      if (typeFilter !== 'all' && order.orderType !== typeFilter) return false;
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (eventFilter === 'reguler' && order.eventId) return false;
      if (eventFilter !== 'all' && eventFilter !== 'reguler' && order.eventId !== eventFilter) {
        return false;
      }
      if (q) {
        const hay = `${order.code} ${order.customerName} ${order.tableNumber || ''} ${order.items.map((i) => i.name).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [nonPosOrders, search, typeFilter, statusFilter, eventFilter]);

  const filteredRevenue = filteredOrders
    .filter((o) => o.status !== 'Dibatalkan')
    .reduce((sum, o) => sum + o.total, 0);

  const handleExportCsv = () => {
    downloadCsv(
      'rekap-pesanan.csv',
      ['Kode', 'Tanggal', 'Jam', 'Pelanggan', 'Jenis Pesanan', 'Meja / Info', 'Event', 'Metode Bayar', 'Status', 'Total'],
      filteredOrders.map((o) => [
        o.code,
        o.date,
        o.time,
        o.customerName,
        formatOrderType(o.orderType),
        o.orderType === 'dine_in' ? o.tableNumber || '-' : o.pickupNote || '-',
        o.eventId ? eventMap[o.eventId] || '-' : 'Reguler',
        o.paymentMethod,
        o.status,
        o.total,
      ]),
    );
  };

  const handleExportPdf = () => {
    const filterDesc = [
      typeFilter !== 'all' ? `Jenis: ${formatOrderType(typeFilter)}` : null,
      statusFilter !== 'all' ? `Status: ${statusFilter}` : null,
      eventFilter === 'reguler'
        ? 'Sumber: Reguler'
        : eventFilter !== 'all' && eventMap[eventFilter]
          ? `Event: ${eventMap[eventFilter]}`
          : null,
      search.trim() ? `Pencarian: "${search.trim()}"` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    downloadRekapPesananPdf({
      orders: filteredOrders,
      events,
      settings,
      filterInfo: filterDesc || undefined,
    });
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white border border-[#E4E7EC] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="relative lg:col-span-4">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode, pelanggan, meja, atau menu..."
              className="w-full h-10 pl-10 pr-4 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
          <div className="lg:col-span-2">
            <select
              aria-label="Filter jenis pesanan"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | OrderType)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="all">Semua Jenis</option>
              <option value="dine_in">Dine In</option>
              <option value="take_away">Take Away</option>
              <option value="antar">Antar</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <select
              aria-label="Filter status pesanan"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="all">Semua Status</option>
              <option value="Menunggu">Menunggu</option>
              <option value="Diproses">Diproses</option>
              <option value="Selesai">Selesai</option>
              <option value="Dibatalkan">Dibatalkan</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <select
              aria-label="Filter event"
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="all">Semua Sumber</option>
              <option value="reguler">Reguler</option>
              {events.map((evt) => (
                <option key={evt.id} value={evt.id}>
                  {evt.name}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2 flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredOrders.length === 0}
              className="flex-1 h-10 inline-flex items-center justify-center gap-1 px-2.5 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] disabled:opacity-50 text-[12.5px] font-medium text-[#111827] whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={filteredOrders.length === 0}
              className="flex-1 h-10 inline-flex items-center justify-center gap-1 px-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-50 text-[12.5px] font-medium text-white whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-[#F2F4F7] flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#4B5563]">
          <span className="tabular-nums">Menampilkan {filteredOrders.length} pesanan</span>
          <span className="tabular-nums">
            Total nominal (non-batal):{' '}
            <strong className="font-mono font-semibold text-[#111827]">
              {formatRupiah(filteredRevenue)}
            </strong>
          </span>
        </div>
      </div>

      {/* Orders Ledger Table */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[980px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                <th className="py-3 px-5">Kode</th>
                <th className="py-3 px-4">Tanggal &amp; Jam</th>
                <th className="py-3 px-4">Pelanggan</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4">No. Meja</th>
                <th className="py-3 px-4">Ringkasan Item</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 px-5 text-center text-[#6B7280]">
                    Tidak ada pesanan yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#F8F9FA] transition-colors">
                    <td className="py-3.5 px-5 font-mono tabular-nums font-medium text-[#111827]">
                      {order.code}
                    </td>
                    <td className="py-3.5 px-4 tabular-nums text-[#4B5563] whitespace-nowrap">
                      {formatShortDate(order.date)} · {order.time}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[#111827]">{order.customerName}</p>
                      {order.eventId && eventMap[order.eventId] && (
                        <p className="text-[12px] text-[#6B7280] truncate max-w-[180px]">
                          {eventMap[order.eventId]}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-[#111827]">{formatOrderType(order.orderType)}</p>
                      {order.orderType !== 'dine_in' && order.pickupNote && (
                        <p className="text-[12px] text-[#6B7280] truncate max-w-[160px]">
                          {order.pickupNote}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-[#111827]">
                      {order.orderType === 'dine_in' ? (
                        <span className="font-medium">{order.tableNumber || 'Belum dipilih'}</span>
                      ) : (
                        <span className="text-[#9CA3AF]">-</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-[#4B5563] max-w-[240px] truncate">
                      {order.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-[#111827]">
                      {formatRupiah(order.total)}
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        aria-label={`Ubah status ${order.code}`}
                        value={order.status}
                        onChange={(e) => {
                          const nextStatus = e.target.value as OrderStatus;
                          if (nextStatus === 'Dibatalkan' && order.status !== 'Dibatalkan') {
                            void confirm({
                              title: `Batalkan Pesanan ${order.code}?`,
                              message: `Pesanan atas nama ${order.customerName} akan ditandai Dibatalkan dan tidak masuk hitungan omzet aktif.`,
                              confirmLabel: 'Ya, Batalkan',
                              tone: 'danger',
                            }).then((ok) => {
                              if (ok) onUpdateStatus(order.id, nextStatus);
                            });
                            return;
                          }
                          onUpdateStatus(order.id, nextStatus);
                        }}
                        className={`bg-transparent border border-[#E4E7EC] rounded-md px-2.5 py-1 text-[12.5px] focus:border-[#0F5132] focus:outline-none cursor-pointer ${STATUS_SELECT_CLASS[order.status]}`}
                      >
                        <option value="Menunggu">Menunggu</option>
                        <option value="Diproses">Diproses</option>
                        <option value="Selesai">Selesai</option>
                        <option value="Dibatalkan">Dibatalkan</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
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
