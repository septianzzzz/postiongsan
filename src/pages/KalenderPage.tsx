import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CalendarEventCategory,
  CalendarEventRecord,
  EventRecord,
  Order,
} from '../types';
import {
  formatDateIndo,
  formatOrderType,
  formatRupiah,
  getTodayIso,
  shiftIsoDate,
} from '../utils/format';
import { resolveEventDateRange } from '../utils/eventStatus';

interface KalenderPageProps {
  calendarEvents: CalendarEventRecord[];
  events: EventRecord[];
  orders: Order[];
  onSaveCalendarEvent: (entry: CalendarEventRecord, isNew: boolean) => void;
  onDeleteCalendarEvent: (entryId: string) => void;
  onOpenReceipt: (order: Order) => void;
}

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const CATEGORIES: CalendarEventCategory[] = ['Jadwal', 'Belanja', 'Persiapan', 'Libur', 'Lainnya'];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getMonthTitle(year: number, monthIndex: number): string {
  const dt = new Date(year, monthIndex, 1);
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(dt);
}

export function KalenderPage({
  calendarEvents,
  events,
  orders,
  onSaveCalendarEvent,
  onDeleteCalendarEvent,
  onOpenReceipt,
}: KalenderPageProps) {
  const todayIso = getTodayIso();
  const [todayYear, todayMonth] = todayIso.split('-').map(Number);
  const [viewYear, setViewYear] = useState(todayYear || 2027);
  const [viewMonth, setViewMonth] = useState((todayMonth || 1) - 1);
  const [selectedDate, setSelectedDate] = useState(todayIso);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<CalendarEventRecord | null>(null);
  const [title, setTitle] = useState('');
  const [dateInput, setDateInput] = useState(todayIso);
  const [timeInput, setTimeInput] = useState('');
  const [category, setCategory] = useState<CalendarEventCategory>('Jadwal');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');

  const agendaByDate = useMemo(() => {
    const map = new Map<string, CalendarEventRecord[]>();
    for (const item of calendarEvents) {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  }, [calendarEvents]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, EventRecord[]>();
    for (const evt of events) {
      const { start, end } = resolveEventDateRange(evt.date, evt.endDate);
      if (!start) continue;
      let cursor = start;
      let guard = 0;
      while (cursor <= end && guard < 366) {
        const list = map.get(cursor) || [];
        list.push(evt);
        map.set(cursor, list);
        if (cursor === end) break;
        cursor = shiftIsoDate(cursor, 1);
        guard += 1;
      }
    }
    return map;
  }, [events]);

  const ordersByDate = useMemo(() => {
    const map = new Map<string, Order[]>();
    for (const ord of orders) {
      if (ord.status === 'Dibatalkan') continue;
      const list = map.get(ord.date) || [];
      list.push(ord);
      map.set(ord.date, list);
    }
    return map;
  }, [orders]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Senin = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];
    for (let i = 0; i < totalCells; i++) {
      const dt = new Date(viewYear, viewMonth, i - startOffset + 1);
      const iso = toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate());
      cells.push({
        iso,
        day: dt.getDate(),
        inMonth: dt.getMonth() === viewMonth,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const [y, m] = todayIso.split('-').map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
    setSelectedDate(todayIso);
  };

  const openCreateModal = (targetDate = selectedDate) => {
    setEditingEntry(null);
    setTitle('');
    setDateInput(targetDate);
    setTimeInput('');
    setCategory('Jadwal');
    setNote('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (entry: CalendarEventRecord) => {
    setEditingEntry(entry);
    setTitle(entry.title);
    setDateInput(entry.date);
    setTimeInput(entry.time || '');
    setCategory(entry.category);
    setNote(entry.note || '');
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Judul agenda wajib diisi.');
      return;
    }
    if (!dateInput) {
      setFormError('Tanggal agenda wajib dipilih.');
      return;
    }
    const next: CalendarEventRecord = {
      id: editingEntry ? editingEntry.id : `cal-${Date.now()}`,
      title: title.trim(),
      date: dateInput,
      time: timeInput.trim() || undefined,
      category,
      note: note.trim() || undefined,
      done: editingEntry ? editingEntry.done : false,
    };
    onSaveCalendarEvent(next, !editingEntry);
    setSelectedDate(dateInput);
    setModalOpen(false);
  };

  const selectedAgendas = useMemo(() => {
    const list = agendaByDate.get(selectedDate) || [];
    return [...list].sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
  }, [agendaByDate, selectedDate]);

  const selectedEvents = eventsByDate.get(selectedDate) || [];
  const selectedOrders = useMemo(() => {
    const list = ordersByDate.get(selectedDate) || [];
    return [...list].sort((a, b) => a.time.localeCompare(b.time));
  }, [ordersByDate, selectedDate]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Calendar Grid */}
      <section className="xl:col-span-8 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-[17px] font-semibold text-[#111827] capitalize min-w-[155px]">
              {getMonthTitle(viewYear, viewMonth)}
            </h2>
            <div className="inline-flex items-center rounded-lg border border-[#D0D5DD] overflow-hidden">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Bulan sebelumnya"
                className="p-2 bg-white hover:bg-[#F2F4F7] text-[#374151] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="px-3 py-1.5 text-[12.5px] font-medium text-[#111827] bg-white hover:bg-[#F2F4F7] border-x border-[#D0D5DD] whitespace-nowrap cursor-pointer"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Bulan berikutnya"
                className="p-2 bg-white hover:bg-[#F2F4F7] text-[#374151] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openCreateModal(selectedDate)}
            className="h-9 px-3.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Agenda</span>
          </button>
        </div>

        <div className="grid grid-cols-7 border-b border-[#E4E7EC] bg-[#F8F9FA]">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-2.5 px-2 text-center text-[12px] font-semibold text-[#4B5563]"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-[#F2F4F7]">
          {calendarCells.map((cell) => {
            const isSelected = cell.iso === selectedDate;
            const isToday = cell.iso === todayIso;
            const dayAgendas = agendaByDate.get(cell.iso) || [];
            const dayEvents = eventsByDate.get(cell.iso) || [];
            const dayOrders = ordersByDate.get(cell.iso) || [];

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => setSelectedDate(cell.iso)}
                className={`min-h-[88px] sm:min-h-[104px] p-2 text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#EBF3EE]/75 ring-1 ring-inset ring-[#0F5132]'
                    : cell.inMonth
                    ? 'bg-white hover:bg-[#F8F9FA]'
                    : 'bg-[#F8F9FA]/60 text-[#9CA3AF] hover:bg-[#F2F4F7]/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`font-mono text-[12.5px] tabular-nums leading-none px-1.5 py-1 rounded ${
                      isToday
                        ? 'bg-[#0F5132] text-white font-semibold'
                        : isSelected
                        ? 'text-[#0F5132] font-semibold'
                        : cell.inMonth
                        ? 'text-[#111827] font-medium'
                        : 'text-[#9CA3AF]'
                    }`}
                  >
                    {cell.day}
                  </span>
                  {dayOrders.length > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-[#4B5563] truncate">
                      {dayOrders.length} trx
                    </span>
                  )}
                </div>

                <div className="space-y-1 mt-0.5 w-full overflow-hidden">
                  {dayEvents.slice(0, 1).map((evt) => (
                    <p
                      key={evt.id}
                      className="text-[11px] font-medium text-[#0F5132] bg-[#EBF3EE] px-1.5 py-0.5 rounded truncate"
                    >
                      {evt.name}
                    </p>
                  ))}
                  {dayAgendas.slice(0, 2).map((ag) => (
                    <p
                      key={ag.id}
                      className={`text-[11px] px-1.5 py-0.5 rounded truncate ${
                        ag.done
                          ? 'text-[#6B7280] line-through bg-[#F2F4F7]'
                          : 'text-[#111827] bg-[#F8F9FA] border border-[#E4E7EC]'
                      }`}
                    >
                      {ag.time ? `${ag.time} ` : ''}
                      {ag.title}
                    </p>
                  ))}
                  {dayAgendas.length + dayEvents.length > 3 && (
                    <p className="text-[10.5px] text-[#6B7280] px-1 tabular-nums">
                      +{dayAgendas.length + dayEvents.length - 3} lainnya
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Day Panel */}
      <aside className="xl:col-span-4 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-[#6B7280]">Detail Tanggal</p>
            <h3 className="font-display text-[15.5px] font-semibold text-[#111827] truncate">
              {formatDateIndo(selectedDate)}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => openCreateModal(selectedDate)}
            className="h-9 px-3 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[12.5px] font-medium text-[#111827] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Agenda</span>
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Agenda List */}
          <div className="space-y-2.5">
            <h4 className="text-[13px] font-semibold text-[#111827]">
              Agenda &amp; Jadwal ({selectedAgendas.length})
            </h4>
            {selectedAgendas.length === 0 ? (
              <p className="text-[13px] text-[#6B7280] py-2">
                Belum ada agenda atau catatan di tanggal ini.
              </p>
            ) : (
              <ul className="divide-y divide-[#F2F4F7]">
                {selectedAgendas.map((entry) => (
                  <li key={entry.id} className="py-2.5 flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveCalendarEvent({ ...entry, done: !entry.done }, false)
                        }
                        aria-label={
                          entry.done ? `Tandai belum selesai: ${entry.title}` : `Tandai selesai: ${entry.title}`
                        }
                        className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                          entry.done
                            ? 'bg-[#0F5132] border-[#0F5132] text-white'
                            : 'bg-white border-[#D0D5DD] hover:border-[#0F5132]'
                        }`}
                      >
                        {entry.done && <Check className="w-3.5 h-3.5" />}
                      </button>
                      <div className="min-w-0">
                        <p
                          className={`text-[13.5px] font-medium ${
                            entry.done ? 'line-through text-[#6B7280]' : 'text-[#111827]'
                          }`}
                        >
                          {entry.title}
                        </p>
                        <p className="text-[12px] text-[#6B7280] mt-0.5 tabular-nums">
                          {entry.category}
                          {entry.time ? ` · ${entry.time}` : ''}
                        </p>
                        {entry.note && (
                          <p className="text-[12px] text-[#4B5563] mt-1">{entry.note}</p>
                        )}
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(entry)}
                        aria-label={`Ubah ${entry.title}`}
                        className="p-1.5 rounded-md text-[#6B7280] hover:bg-[#F2F4F7] hover:text-[#111827] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCalendarEvent(entry.id)}
                        aria-label={`Hapus ${entry.title}`}
                        className="p-1.5 rounded-md text-[#6B7280] hover:bg-[#FFF1F2] hover:text-[#BE123C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Linked Events */}
          {selectedEvents.length > 0 && (
            <div className="pt-4 border-t border-[#E4E7EC] space-y-2.5">
              <h4 className="text-[13px] font-semibold text-[#111827]">
                Daftar Event ({selectedEvents.length})
              </h4>
              <ul className="space-y-2">
                {selectedEvents.map((evt) => (
                  <li key={evt.id} className="p-3 rounded-lg bg-[#F8F9FA] border border-[#E4E7EC]">
                    <p className="text-[13.5px] font-semibold text-[#0F5132]">{evt.name}</p>
                    <p className="text-[12px] text-[#4B5563] mt-0.5">
                      {evt.location || 'Lokasi belum diisi'} ·{' '}
                      <span
                        className={
                          evt.status === 'Berlangsung'
                            ? 'text-[#0F5132] font-medium'
                            : evt.status === 'Terjadwal'
                              ? 'text-[#B45309] font-medium'
                              : 'text-[#4B5563] font-medium'
                        }
                      >
                        {evt.status}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Orders on Date */}
          <div className="pt-4 border-t border-[#E4E7EC] space-y-2.5">
            <h4 className="text-[13px] font-semibold text-[#111827]">
              Pesanan pada Tanggal Ini ({selectedOrders.length})
            </h4>
            {selectedOrders.length === 0 ? (
              <p className="text-[13px] text-[#6B7280]">Tidak ada pesanan pada tanggal ini.</p>
            ) : (
              <ul className="divide-y divide-[#F2F4F7] max-h-64 overflow-y-auto">
                {selectedOrders.map((ord) => (
                  <li key={ord.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[#111827] truncate">
                        <span className="font-mono tabular-nums">{ord.code}</span> · {ord.customerName}
                      </p>
                      <p className="text-[12px] text-[#6B7280] tabular-nums">
                        {ord.time} · {formatOrderType(ord.orderType)} ·{' '}
                        {ord.paymentType === 'sebagian' ? 'Sebagian' : 'Lunas'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenReceipt(ord)}
                      className="text-[12.5px] font-mono tabular-nums font-semibold text-[#0F5132] hover:underline shrink-0 cursor-pointer"
                    >
                      {formatRupiah(ord.total)}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </aside>

      {/* Modal Tambah / Ubah Agenda */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="kal-modal-title"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-xl shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
              <h2 id="kal-modal-title" className="font-display text-[16px] font-semibold text-[#111827]">
                {editingEntry ? 'Ubah Agenda Kalender' : 'Tambah Agenda Kalender'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal agenda"
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F2F4F7] hover:text-[#111827] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {formError && (
                <p className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[13px] font-medium text-[#BE123C]">
                  {formError}
                </p>
              )}

              <div>
                <label htmlFor="kal-title" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                  Judul Agenda <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  id="kal-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Belanja bahan pasar pagi / Catering kantor"
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="kal-date" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Tanggal <span className="text-[#BE123C]">*</span>
                  </label>
                  <input
                    id="kal-date"
                    type="date"
                    required
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] tabular-nums focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="kal-time" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Jam (Opsional)
                  </label>
                  <input
                    id="kal-time"
                    type="time"
                    value={timeInput}
                    onChange={(e) => setTimeInput(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] tabular-nums focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="kal-category" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                  Kategori
                </label>
                <select
                  id="kal-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CalendarEventCategory)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] bg-white focus:border-[#0F5132] focus:outline-none cursor-pointer"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="kal-note" className="block text-[13px] font-medium text-[#374151] mb-1.5">
                  Catatan
                </label>
                <textarea
                  id="kal-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Keterangan tambahan..."
                  className="w-full p-3 rounded-lg border border-[#D0D5DD] text-[13.5px] focus:border-[#0F5132] focus:outline-none resize-none"
                />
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
                  {editingEntry ? 'Simpan Perubahan' : 'Simpan Agenda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
