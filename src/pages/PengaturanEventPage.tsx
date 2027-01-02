import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { EventRecord, EventStatus, GlobalSettings, Order, RouteKey } from '../types';
import { getTodayIso } from '../utils/format';
import { computeEventStatus, formatEventDateRange, getEventStatusHint } from '../utils/eventStatus';
import { SYSTEM_CODE_PREFIXES } from '../utils/codeGenerator';

interface PengaturanEventPageProps {
  settings: GlobalSettings;
  events: EventRecord[];
  orders: Order[];
  onSaveSettings: (next: GlobalSettings) => void;
  onSaveEvent: (event: EventRecord, isNew: boolean) => void;
  onDeleteEvent: (eventId: string) => void;
  onNavigate: (route: RouteKey) => void;
}

const STATUS_TEXT_CLASS: Record<EventStatus, string> = {
  Berlangsung: 'text-[#0F5132] font-medium',
  Selesai: 'text-[#4B5563] font-medium',
  Terjadwal: 'text-[#B45309] font-medium',
};

export function PengaturanEventPage({
  settings,
  events,
  orders,
  onSaveSettings,
  onSaveEvent,
  onDeleteEvent,
  onNavigate,
}: PengaturanEventPageProps) {
  const [draft, setDraft] = useState<GlobalSettings>(settings);

  // Event CRUD modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EventRecord | null>(null);
  const [name, setName] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [endDate, setEndDate] = useState(getTodayIso());
  const [location, setLocation] = useState('');
  const [organizer, setOrganizer] = useState('');
  const [targetOrders, setTargetOrders] = useState(String(settings.defaultEventTargetOrders));
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const update = <K extends keyof GlobalSettings>(key: K, value: GlobalSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...draft,
      defaultEventTargetOrders: Math.max(1, Number(draft.defaultEventTargetOrders) || 1),
      eventOrderCodePrefix: SYSTEM_CODE_PREFIXES.eventOrder,
    });
  };

  const openCreate = () => {
    const today = getTodayIso();
    setEditing(null);
    setName('');
    setDate(today);
    setEndDate(today);
    setLocation('');
    setOrganizer('');
    setTargetOrders(String(settings.defaultEventTargetOrders));
    setDescription('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (evt: EventRecord) => {
    setEditing(evt);
    setName(evt.name);
    setDate(evt.date);
    setEndDate(evt.endDate && evt.endDate >= evt.date ? evt.endDate : evt.date);
    setLocation(evt.location);
    setOrganizer(evt.organizer);
    setTargetOrders(String(evt.targetOrders));
    setDescription(evt.description);
    setFormError('');
    setModalOpen(true);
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
    const saved: EventRecord = {
      id: editing ? editing.id : `evt-${Date.now()}`,
      name: name.trim(),
      date: startDate,
      endDate: finalEndDate,
      location: location.trim() || 'Lokasi belum ditentukan',
      organizer: organizer.trim() || 'Internal',
      targetOrders: Math.max(1, Number(targetOrders) || settings.defaultEventTargetOrders),
      status: computeEventStatus(startDate, finalEndDate),
      description: description.trim(),
    };
    onSaveEvent(saved, !editing);
    setModalOpen(false);
  };

  const countLinkedOrders = (eventId: string) =>
    orders.filter((o) => o.eventId === eventId).length;

  return (
    <div className="max-w-5xl space-y-6">
      {/* Konfigurasi Default Event */}
      <form
        onSubmit={handleSaveConfig}
        noValidate
        className="bg-white border border-[#E4E7EC] rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div className="border-b border-[#E4E7EC] pb-3.5">
          <h2 className="font-display text-[16px] font-semibold text-[#111827]">
            Konfigurasi Default Event
          </h2>
          <p className="text-[13px] text-[#6B7280] mt-0.5">
            Atur nilai awal dan perilaku event yang digunakan di Rekap Event, Point of Sale, serta Input Pesanan.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="pe-prefix" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Awalan Kode Pesanan <span className="text-[11px] font-normal text-[#6B7280]">(Otomatis)</span>
            </label>
            <input
              id="pe-prefix"
              type="text"
              value={SYSTEM_CODE_PREFIXES.eventOrder}
              readOnly
              aria-readonly="true"
              title="Kode dibuat otomatis oleh sistem dan tidak dapat diubah"
              className="w-full h-10 px-3 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] text-[#6B7280] font-mono text-[14px] cursor-not-allowed focus:outline-none"
            />
            <p className="text-[11.5px] text-[#6B7280] mt-1">
              Dikelola otomatis oleh sistem untuk mencegah kesamaan kode.
            </p>
          </div>
          <div>
            <label htmlFor="pe-target" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Target Pesanan Bawaan
            </label>
            <input
              id="pe-target"
              type="number"
              min={1}
              value={draft.defaultEventTargetOrders}
              onChange={(e) => update('defaultEventTargetOrders', Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="pe-status" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Status Event <span className="text-[11px] font-normal text-[#6B7280]">(Otomatis)</span>
            </label>
            <input
              id="pe-status"
              type="text"
              value="Otomatis sesuai tanggal"
              readOnly
              aria-readonly="true"
              className="w-full h-10 px-3 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] text-[#6B7280] text-[13.5px] cursor-not-allowed focus:outline-none"
            />
            <p className="text-[11.5px] text-[#6B7280] mt-1">
              Terjadwal sebelum tanggal event, Berlangsung saat tanggal event, dan Selesai setelah lewat.
            </p>
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.requireEventLocation}
              onChange={(e) => update('requireEventLocation', e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
            />
            <span>
              <span className="block text-[13.5px] font-medium text-[#111827]">
                Wajib isi Lokasi saat menambahkan event baru
              </span>
              <span className="block text-[12.5px] text-[#6B7280]">
                Memastikan setiap jadwal bazar atau katering memiliki alamat jelas.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.showCompletedEventsInDropdown}
              onChange={(e) => update('showCompletedEventsInDropdown', e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-[#D0D5DD] accent-[#0F5132]"
            />
            <span>
              <span className="block text-[13.5px] font-medium text-[#111827]">
                Tampilkan event berstatus Selesai pada dropdown pesanan
              </span>
              <span className="block text-[12.5px] text-[#6B7280]">
                Nonaktifkan agar kasir hanya melihat event yang masih Terjadwal atau Berlangsung.
              </span>
            </span>
          </label>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
          >
            Simpan Pengaturan Event
          </button>
        </div>
      </form>

      {/* Kelola Daftar Event */}
      <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Daftar Event
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-0.5">
              Kelola jadwal, target pesanan, dan status event secara terpusat.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('rekap-event')}
              className="px-3.5 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] whitespace-nowrap cursor-pointer"
            >
              Lihat Rekap Event
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3E26] text-white text-[13px] font-medium whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Event</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8F9FA] text-[12px] font-semibold text-[#4B5563]">
                <th className="py-3 px-5">Nama Event</th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Lokasi</th>
                <th className="py-3 px-4 text-right">Target</th>
                <th className="py-3 px-4 text-right">Pesanan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7] text-[13.5px]">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-5 text-center text-[#6B7280]">
                    Belum ada event terdaftar. Klik Tambah Event untuk membuat baru.
                  </td>
                </tr>
              ) : (
                events.map((evt) => {
                  const linked = countLinkedOrders(evt.id);
                  return (
                    <tr key={evt.id} className="hover:bg-[#F8F9FA]">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-[#111827]">{evt.name}</p>
                        <p className="text-[12px] text-[#6B7280]">{evt.organizer}</p>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-[#4B5563] whitespace-nowrap">
                        {formatEventDateRange(evt.date, evt.endDate)}
                      </td>
                      <td className="py-3.5 px-4 text-[#4B5563] max-w-[200px] truncate">
                        {evt.location}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4B5563]">
                        {evt.targetOrders}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#111827]">
                        {linked}
                      </td>
                      <td
                        className={`py-3.5 px-4 ${STATUS_TEXT_CLASS[evt.status]}`}
                        title={getEventStatusHint(evt.date, evt.endDate)}
                      >
                        {evt.status}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(evt)}
                            aria-label={`Ubah ${evt.name}`}
                            className="p-1.5 rounded-md text-[#4B5563] hover:bg-[#F2F4F7] hover:text-[#111827] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEvent(evt.id)}
                            aria-label={`Hapus ${evt.name}`}
                            title={
                              linked > 0
                                ? 'Event masih memiliki pesanan terkait'
                                : 'Hapus event'
                            }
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

      {/* Modal Tambah / Ubah Event */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Ubah Event' : 'Tambah Event'}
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
                {editing ? 'Ubah Data Event' : 'Tambah Event Baru'}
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
                <label htmlFor="pe-evt-name" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Nama Event <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  id="pe-evt-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pe-evt-date" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Tanggal Mulai
                  </label>
                  <input
                    id="pe-evt-date"
                    type="date"
                    value={date}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setDate(nextStart);
                      if (nextStart && (!endDate || endDate < nextStart)) {
                        setEndDate(nextStart);
                      }
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] tabular-nums focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="pe-evt-end-date" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Tanggal Selesai
                  </label>
                  <input
                    id="pe-evt-end-date"
                    type="date"
                    min={date || undefined}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[13.5px] tabular-nums focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pe-evt-target" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Target
                  </label>
                  <input
                    id="pe-evt-target"
                    type="number"
                    min={1}
                    value={targetOrders}
                    onChange={(e) => setTargetOrders(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] font-mono tabular-nums text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="pe-evt-status" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Status <span className="text-[11px] font-normal text-[#6B7280]">(Otomatis)</span>
                  </label>
                  <div
                    id="pe-evt-status"
                    aria-readonly="true"
                    className={`w-full h-10 px-2.5 rounded-lg border border-[#E4E7EC] bg-[#F8F9FA] flex items-center text-[13.5px] ${STATUS_TEXT_CLASS[computeEventStatus(date || getTodayIso(), endDate || date || getTodayIso())]}`}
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
                  <label htmlFor="pe-evt-loc" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Lokasi {settings.requireEventLocation && <span className="text-[#BE123C]">*</span>}
                  </label>
                  <input
                    id="pe-evt-loc"
                    type="text"
                    required={settings.requireEventLocation}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="pe-evt-org" className="block text-[13px] font-medium text-[#374151] mb-1">
                    Penyelenggara
                  </label>
                  <input
                    id="pe-evt-org"
                    type="text"
                    value={organizer}
                    onChange={(e) => setOrganizer(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#D0D5DD] text-[14px] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="pe-evt-desc" className="block text-[13px] font-medium text-[#374151] mb-1">
                  Catatan Singkat
                </label>
                <textarea
                  id="pe-evt-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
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
                {editing ? 'Simpan Perubahan' : 'Simpan Event'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
