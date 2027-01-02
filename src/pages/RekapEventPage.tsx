import { useMemo, useState } from 'react';
import { Calendar, Download, MapPin, Plus, X } from 'lucide-react';
import type { EventRecord, EventStatus, GlobalSettings, Order } from '../types';
import { downloadCsv, formatOrderType, formatRupiah, getTodayIso } from '../utils/format';
import { computeEventStatus, formatEventDateRange, getEventStatusHint } from '../utils/eventStatus';
import { downloadRekapEventDetailPdf } from '../utils/rekapPdf';

interface RekapEventPageProps {
  events: EventRecord[];
  orders: Order[];
  settings: GlobalSettings;
  onCreateEvent: (event: EventRecord) => void;
  onUpdateEventStatus?: (eventId: string, status: EventStatus) => void;
  onOpenReceipt: (order: Order) => void;
  onOpenInvoice: (order: Order) => void;
}

const EVENT_STATUS_TEXT: Record<EventStatus, string> = {
  Berlangsung: 'text-[#0F5132] font-medium',
  Selesai: 'text-[#4B5563] font-medium',
  Terjadwal: 'text-[#B45309] font-medium',
};

export function RekapEventPage({
  events,
  orders,
  settings,
  onCreateEvent,
  onOpenReceipt,
  onOpenInvoice,
}: RekapEventPageProps) {
  const [selectedEventId, setSelectedEventId] = useState<string>(events[0]?.id || '');
  const [statusFilter, setStatusFilter] = useState<'all' | EventStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);

  // Add event form
  const [name, setName] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [endDate, setEndDate] = useState(getTodayIso());
  const [location, setLocation] = useState('');
  const [organizer, setOrganizer] = useState('');
  const [targetOrders, setTargetOrders] = useState(String(settings.defaultEventTargetOrders));
  const [description, setDescription] = useState('');

  const eventStats = useMemo(() => {
    return events.map((evt) => {
      const linked = orders.filter((o) => o.eventId === evt.id && o.status !== 'Dibatalkan');
      const revenue = linked.reduce((s, o) => s + o.total, 0);
      return { event: evt, orders: linked, revenue, count: linked.length };
    });
  }, [events, orders]);

  const filteredStats = eventStats.filter((s) =>
    statusFilter === 'all' ? true : s.event.status === statusFilter,
  );

  const totalEventRevenue = eventStats.reduce((s, x) => s + x.revenue, 0);
  const totalEventOrders = eventStats.reduce((s, x) => s + x.count, 0);
  const activeCount = events.filter((e) => e.status === 'Berlangsung').length;

  const [formError, setFormError] = useState('');

  const selectedDetail = eventStats.find((s) => s.event.id === selectedEventId) || filteredStats[0];

  const handleExportEventCsv = () => {
    if (!selectedDetail) return;
    const safeEventName = selectedDetail.event.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadCsv(
      `rekap-event-${safeEventName}.csv`,
      ['Kode', 'Tanggal', 'Jam', 'Pelanggan', 'Jenis Pesanan', 'Pembayaran', 'Status', 'Total'],
      selectedDetail.orders.map((o) => [
        o.code,
        o.date,
        o.time,
        o.customerName,
        formatOrderType(o.orderType),
        o.paymentMethod,
        o.status,
        o.total,
      ]),
    );
  };

  const handleExportEventPdf = () => {
    if (!selectedDetail) return;
    downloadRekapEventDetailPdf({
      event: selectedDetail.event,
      orders: selectedDetail.orders,
      settings,
    });
  };

  const handleSubmitEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Nama event wajib diisi.');
      return;
    }
    if (settings.requireEventLocation && !location.trim()) {
      setFormError('Lokasi event wajib diisi sesuai pengaturan event.');
      return;
    }
    const startDate = date || getTodayIso();
    const finalEndDate = endDate || startDate;
    if (finalEndDate < startDate) {
      setFormError('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    setFormError('');
    const newEvt: EventRecord = {
      id: `evt-${Date.now()}`,
      name: name.trim(),
      date: startDate,
      endDate: finalEndDate,
      location: location.trim() || 'Lokasi belum ditentukan',
      organizer: organizer.trim() || 'Internal',
      targetOrders: Math.max(1, Number(targetOrders) || settings.defaultEventTargetOrders),
      status: computeEventStatus(startDate, finalEndDate),
      description: description.trim(),
    };
    onCreateEvent(newEvt);
    setSelectedEventId(newEvt.id);
    setModalOpen(false);
    setName('');
    setDate(getTodayIso());
    setEndDate(getTodayIso());
    setLocation('');
    setOrganizer('');
    setTargetOrders(String(settings.defaultEventTargetOrders));
    setDescription('');
  };

  return (
    <div className="space-y-6">
      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E7EC] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Total Event</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {events.length}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">{activeCount} sedang berlangsung</p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Pesanan Terkait Event</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {totalEventOrders}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">Akumulasi semua event</p>
        </div>
        <div className="p-5">
          <p className="text-[12.5px] text-[#6B7280]">Pendapatan Event</p>
          <p className="font-mono text-[22px] font-semibold tabular-nums text-[#111827] mt-1.5">
            {formatRupiah(totalEventRevenue)}
          </p>
          <p className="text-[12px] text-[#6B7280] mt-1">Pesanan non-batal</p>
        </div>
        <div className="p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-[12.5px] text-[#6B7280]">Pencatatan Event</p>
            <p className="text-[13px] text-[#111827] mt-1">Hubungkan transaksi ke bazar atau rapat.</p>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah</span>
          </button>
        </div>
      </div>

      {/* Event Table */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-[15.5px] font-semibold text-[#111827]">
            Daftar Rekap Event
          </h2>
          <div className="flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-lg self-start sm:self-auto overflow-x-auto">
            {([
              ['all', 'Semua'],
              ['Berlangsung', 'Berlangsung'],
              ['Terjadwal', 'Terjadwal'],
              ['Selesai', 'Selesai'],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-3 py-1.5 rounded-md text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === val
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
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                <th className="py-3 px-5">Nama Event</th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Lokasi</th>
                <th className="py-3 px-4 text-right">Capaian Pesanan</th>
                <th className="py-3 px-4 text-right">Pendapatan</th>
                <th className="py-3 px-5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
              {filteredStats.map(({ event, count, revenue }) => {
                const isSelected = selectedDetail?.event.id === event.id;
                return (
                  <tr
                    key={event.id}
                    onClick={() => setSelectedEventId(event.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#EBF3EE]/60' : 'hover:bg-[#F8F9FA]'
                    }`}
                  >
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-[#111827]">{event.name}</p>
                      <p className="text-[12px] text-[#6B7280] mt-0.5">{event.organizer}</p>
                    </td>
                    <td className="py-3.5 px-4 tabular-nums text-[#4B5563] whitespace-nowrap">
                      {formatEventDateRange(event.date, event.endDate)}
                    </td>
                    <td className="py-3.5 px-4 text-[#4B5563]">{event.location}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#111827]">
                      {count} / {event.targetOrders}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-[#111827]">
                      {formatRupiah(revenue)}
                    </td>
                    <td className="py-3.5 px-5">
                      <span
                        title={getEventStatusHint(event.date, event.endDate)}
                        className={`inline-block text-[13px] ${EVENT_STATUS_TEXT[event.status]}`}
                      >
                        {event.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Selected Event Breakdown */}
      {selectedDetail && (
        <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[16px] font-semibold text-[#111827]">
                Rincian: {selectedDetail.event.name}
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#6B7280] mt-1">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  {formatEventDateRange(selectedDetail.event.date, selectedDetail.event.endDate)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  {selectedDetail.event.location}
                </span>
              </div>
              {selectedDetail.event.description && (
                <p className="text-[13px] text-[#4B5563] mt-2">{selectedDetail.event.description}</p>
              )}
            </div>
            <div className="flex flex-col sm:items-end gap-2 shrink-0">
              <div className="text-left sm:text-right">
                <p className="text-[12px] text-[#6B7280]">Total Pendapatan Event</p>
                <p className="font-mono text-[19px] font-semibold tabular-nums text-[#0F5132]">
                  {formatRupiah(selectedDetail.revenue)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportEventCsv}
                  disabled={selectedDetail.orders.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] disabled:opacity-50 text-[12px] font-medium text-[#111827] cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportEventPdf}
                  disabled={selectedDetail.orders.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] disabled:opacity-50 text-[12px] font-medium text-white cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh PDF</span>
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                  <th className="py-3 px-5">Kode</th>
                  <th className="py-3 px-4">Pelanggan</th>
                  <th className="py-3 px-4">Jenis</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
                {selectedDetail.orders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-5 text-center text-[#6B7280]">
                      Belum ada pesanan yang dikaitkan ke event ini. Anda dapat mengaitkan event dari
                      halaman Point of Sale atau Input Pesanan.
                    </td>
                  </tr>
                ) : (
                  selectedDetail.orders.map((order) => (
                    <tr key={order.id} className="hover:bg-[#F8F9FA]">
                      <td className="py-3 px-5 font-mono tabular-nums font-medium text-[#111827]">
                        {order.code}
                      </td>
                      <td className="py-3 px-4 text-[#111827]">{order.customerName}</td>
                      <td className="py-3 px-4 text-[#4B5563]">{formatOrderType(order.orderType)}</td>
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
      )}

      {/* Modal Tambah Event */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tambah Event Baru"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitEvent}
            noValidate
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
              <h2 className="font-display text-[16px] font-semibold text-[#111827]">
                Tambah Event Baru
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
                <label htmlFor="evt-name" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Nama Event <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  id="evt-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Bazar Kuliner Kemang"
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="evt-date" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Tanggal Mulai
                  </label>
                  <input
                    id="evt-date"
                    type="date"
                    value={date}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setDate(nextStart);
                      if (nextStart && (!endDate || endDate < nextStart)) {
                        setEndDate(nextStart);
                      }
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] tabular-nums focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="evt-end-date" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Tanggal Selesai
                  </label>
                  <input
                    id="evt-end-date"
                    type="date"
                    min={date || undefined}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] tabular-nums focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="evt-target" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Target Pesanan
                  </label>
                  <input
                    id="evt-target"
                    type="number"
                    min={1}
                    value={targetOrders}
                    onChange={(e) => setTargetOrders(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="evt-status-auto" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Status <span className="text-[11px] font-normal text-[#6B7280]">(Otomatis)</span>
                  </label>
                  <div
                    id="evt-status-auto"
                    aria-readonly="true"
                    className={`w-full h-10 px-3 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] flex items-center text-[13.5px] ${EVENT_STATUS_TEXT[computeEventStatus(date || getTodayIso(), endDate || date || getTodayIso())]}`}
                  >
                    {computeEventStatus(date || getTodayIso(), endDate || date || getTodayIso())}
                  </div>
                </div>
              </div>
              <p className="text-[12px] text-[#6B7280] -mt-2">
                {getEventStatusHint(date || getTodayIso(), endDate || date || getTodayIso())}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="evt-loc" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Lokasi {settings.requireEventLocation && <span className="text-[#BE123C]">*</span>}
                  </label>
                  <input
                    id="evt-loc"
                    type="text"
                    required={settings.requireEventLocation}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Nama gedung / booth"
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="evt-org" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Penyelenggara
                  </label>
                  <input
                    id="evt-org"
                    type="text"
                    value={organizer}
                    onChange={(e) => setOrganizer(e.target.value)}
                    placeholder="Nama komunitas / klien"
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="evt-desc" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Catatan Singkat
                </label>
                <textarea
                  id="evt-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Rincian kebutuhan atau menu unggulan event..."
                  className="w-full p-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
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
                Simpan Event
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
