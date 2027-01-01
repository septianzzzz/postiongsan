import { useMemo, useState, type FormEvent } from 'react';
import { Download, Search, X } from 'lucide-react';
import type { EventRecord, GlobalSettings, Order, OrderType, PaymentType } from '../types';
import {
  downloadCsv,
  formatOrderType,
  formatRupiah,
  formatShortDate,
  getTodayIso,
} from '../utils/format';
import { downloadRekapPesananPdf } from '../utils/rekapPdf';
import { isPosTransaction } from '../utils/orderFilters';

export interface PaymentStatusUpdatePayload {
  paymentType: PaymentType;
  settlementAmount?: number;
  settlementNote?: string;
  settlementDate?: string;
}

interface RekapPesananPageProps {
  orders: Order[];
  events: EventRecord[];
  settings: GlobalSettings;
  onUpdatePaymentStatus: (orderId: string, payload: PaymentStatusUpdatePayload) => void;
  onOpenReceipt: (order: Order) => void;
  onOpenInvoice: (order: Order) => void;
}

const PAYMENT_STATUS_SELECT_CLASS: Record<PaymentType, string> = {
  lunas: 'text-[#15803D] font-medium',
  sebagian: 'text-[#B45309] font-medium',
};

function getOrderPaymentStatus(order: Order): PaymentType {
  return order.paymentType === 'sebagian' ? 'sebagian' : 'lunas';
}

export function RekapPesananPage({
  orders,
  events,
  settings,
  onUpdatePaymentStatus,
  onOpenReceipt,
  onOpenInvoice,
}: RekapPesananPageProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | OrderType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentType>('all');
  const [eventFilter, setEventFilter] = useState<string>('all');

  const [settlingOrder, setSettlingOrder] = useState<Order | null>(null);
  const [settlementAmountInput, setSettlementAmountInput] = useState('');
  const [settlementNoteInput, setSettlementNoteInput] = useState('');
  const [settlementError, setSettlementError] = useState('');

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
      if (statusFilter !== 'all' && getOrderPaymentStatus(order) !== statusFilter) return false;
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

  const openSettlementModal = (order: Order) => {
    const remaining = Math.max(0, order.total - (order.partialPaymentAmount ?? 0));
    const defaultNominal = remaining > 0 ? remaining : order.total;
    setSettlingOrder(order);
    setSettlementAmountInput(defaultNominal > 0 ? String(defaultNominal) : '');
    setSettlementNoteInput('');
    setSettlementError('');
  };

  const closeSettlementModal = () => {
    setSettlingOrder(null);
    setSettlementAmountInput('');
    setSettlementNoteInput('');
    setSettlementError('');
  };

  const handleSubmitSettlement = (e: FormEvent) => {
    e.preventDefault();
    if (!settlingOrder) return;

    const nominal = Number(settlementAmountInput);
    if (!Number.isFinite(nominal) || nominal <= 0) {
      setSettlementError('Nominal pelunasan harus lebih dari Rp 0.');
      return;
    }

    onUpdatePaymentStatus(settlingOrder.id, {
      paymentType: 'lunas',
      settlementAmount: Math.round(nominal),
      settlementNote: settlementNoteInput.trim(),
      settlementDate: getTodayIso(),
    });
    closeSettlementModal();
  };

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
        getOrderPaymentStatus(o) === 'sebagian' ? 'Sebagian' : 'Lunas',
        o.total,
      ]),
    );
  };

  const handleExportPdf = () => {
    const filterDesc = [
      typeFilter !== 'all' ? `Jenis: ${formatOrderType(typeFilter)}` : null,
      statusFilter !== 'all'
        ? `Status: ${statusFilter === 'lunas' ? 'Lunas' : 'Sebagian'}`
        : null,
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

  const parsedSettlementPreview = Number(settlementAmountInput);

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
              aria-label="Filter status pembayaran"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | PaymentType)}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
            >
              <option value="all">Semua Status</option>
              <option value="lunas">Lunas</option>
              <option value="sebagian">Sebagian</option>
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
                filteredOrders.map((order) => {
                  const currentPaymentStatus = getOrderPaymentStatus(order);
                  return (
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
                          value={currentPaymentStatus}
                          onChange={(e) => {
                            const nextStatus = e.target.value as PaymentType;
                            if (nextStatus === currentPaymentStatus) return;
                            if (currentPaymentStatus === 'sebagian' && nextStatus === 'lunas') {
                              openSettlementModal(order);
                              return;
                            }
                            onUpdatePaymentStatus(order.id, { paymentType: nextStatus });
                          }}
                          className={`bg-transparent border border-[#E4E7EC] rounded-md px-2.5 py-1 text-[12.5px] focus:border-[#0F5132] focus:outline-none cursor-pointer ${PAYMENT_STATUS_SELECT_CLASS[currentPaymentStatus]}`}
                        >
                          <option value="lunas">Lunas</option>
                          <option value="sebagian">Sebagian</option>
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Settlement Modal when changing Sebagian -> Lunas */}
      {settlingOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settlement-modal-title"
          onClick={closeSettlementModal}
        >
          <div
            className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
              <div>
                <h2
                  id="settlement-modal-title"
                  className="font-display text-[16px] font-semibold text-[#111827]"
                >
                  Pelunasan Pembayaran
                </h2>
                <p className="text-[12.5px] font-mono tabular-nums text-[#6B7280] mt-0.5">
                  {settlingOrder.code} · {settlingOrder.customerName}
                </p>
              </div>
              <button
                type="button"
                onClick={closeSettlementModal}
                aria-label="Tutup pop up pelunasan"
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F2F4F7] hover:text-[#111827] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitSettlement} className="p-5 space-y-4">
              <div className="p-3.5 rounded-lg bg-[#F8F9FA] border border-[#E4E7EC] space-y-1.5 text-[13px]">
                <div className="flex justify-between gap-4">
                  <span className="text-[#6B7280]">Total Tagihan</span>
                  <span className="font-mono tabular-nums font-semibold text-[#111827]">
                    {formatRupiah(settlingOrder.total)}
                  </span>
                </div>
                {settlingOrder.partialPaymentAmount !== undefined && (
                  <>
                    <div className="flex justify-between gap-4">
                      <span className="text-[#6B7280]">Sudah Dibayar (Sebagian)</span>
                      <span className="font-mono tabular-nums text-[#111827]">
                        {formatRupiah(settlingOrder.partialPaymentAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4 pt-1 border-t border-[#E4E7EC]">
                      <span className="text-[#6B7280]">Sisa Pembayaran</span>
                      <span className="font-mono tabular-nums font-semibold text-[#B45309]">
                        {formatRupiah(
                          Math.max(0, settlingOrder.total - settlingOrder.partialPaymentAmount),
                        )}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between gap-4 pt-1 border-t border-[#E4E7EC]">
                  <span className="text-[#6B7280]">Tanggal Pelunasan</span>
                  <span className="tabular-nums font-medium text-[#111827]">
                    {formatShortDate(getTodayIso())}
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="settlement-amount"
                  className="block text-[13px] font-medium text-[#111827] mb-1.5"
                >
                  Nominal <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  id="settlement-amount"
                  type="number"
                  min={1}
                  step="any"
                  required
                  autoFocus
                  value={settlementAmountInput}
                  onChange={(e) => {
                    setSettlementAmountInput(e.target.value);
                    if (settlementError) setSettlementError('');
                  }}
                  placeholder="Masukkan nominal pelunasan"
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[13.5px] text-[#111827] focus:border-[#0F5132] focus:outline-none"
                />
                {Number.isFinite(parsedSettlementPreview) && parsedSettlementPreview > 0 && (
                  <p className="text-[12px] text-[#6B7280] mt-1 font-mono tabular-nums">
                    Terbaca: {formatRupiah(Math.round(parsedSettlementPreview))}
                  </p>
                )}
                {settlementError && (
                  <p className="text-[12px] text-[#BE123C] mt-1">{settlementError}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="settlement-note"
                  className="block text-[13px] font-medium text-[#111827] mb-1.5"
                >
                  Keterangan
                </label>
                <textarea
                  id="settlement-note"
                  rows={3}
                  maxLength={500}
                  value={settlementNoteInput}
                  onChange={(e) => setSettlementNoteInput(e.target.value)}
                  placeholder="Contoh: Pelunasan via Transfer BCA / Tunai di kasir"
                  className="w-full px-3 py-2 rounded-lg border border-[#D0D5DD] text-[13.5px] text-[#111827] focus:border-[#0F5132] focus:outline-none resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeSettlementModal}
                  className="h-10 px-4 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13.5px] font-medium text-[#374151] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-10 px-4 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-[13.5px] font-medium text-white cursor-pointer"
                >
                  Simpan Pelunasan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
