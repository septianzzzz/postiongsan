import type { EventRecord, EventStatus } from '../types';
import { formatShortDate, getTodayIso } from './format';

/**
 * Menormalisasi tanggal event ke format ISO YYYY-MM-DD (10 karakter pertama).
 */
function normalizeIsoDate(value?: string): string {
  const trimmed = (value || '').trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

/**
 * Mengembalikan pasangan tanggal mulai dan selesai yang sudah dinormalisasi.
 * Jika tanggal selesai kosong atau lebih awal dari tanggal mulai, fallback ke tanggal mulai.
 */
export function resolveEventDateRange(
  startDate: string,
  endDate?: string,
): { start: string; end: string } {
  const start = normalizeIsoDate(startDate);
  const rawEnd = normalizeIsoDate(endDate);
  if (!start) return { start: '', end: rawEnd };
  const end = rawEnd && rawEnd >= start ? rawEnd : start;
  return { start, end };
}

/**
 * Memformat tampilan rentang tanggal event untuk tabel, rincian, dan PDF.
 */
export function formatEventDateRange(startDate: string, endDate?: string): string {
  const { start, end } = resolveEventDateRange(startDate, endDate);
  if (!start) return '-';
  if (!end || end === start) return formatShortDate(start);
  return `${formatShortDate(start)} – ${formatShortDate(end)}`;
}

/**
 * Menentukan status event secara otomatis berdasarkan perbandingan
 * rentang tanggal mulai–selesai event dengan tanggal hari ini (lokal YYYY-MM-DD):
 * - sebelum tanggal mulai               -> 'Terjadwal'
 * - di antara tanggal mulai s/d selesai -> 'Berlangsung'
 * - setelah melewati tanggal selesai    -> 'Selesai'
 */
export function computeEventStatus(
  startDate: string,
  endDate?: string,
  todayIso: string = getTodayIso(),
): EventStatus {
  const { start, end } = resolveEventDateRange(startDate, endDate);
  const normalizedToday = normalizeIsoDate(todayIso) || getTodayIso();

  if (!start) return 'Terjadwal';
  if (normalizedToday < start) return 'Terjadwal';
  if (normalizedToday <= end) return 'Berlangsung';
  return 'Selesai';
}

/**
 * Mengembalikan keterangan singkat alasan status otomatis berdasarkan rentang tanggal.
 */
export function getEventStatusHint(
  startDate: string,
  endDate?: string,
  todayIso: string = getTodayIso(),
): string {
  const status = computeEventStatus(startDate, endDate, todayIso);
  if (status === 'Terjadwal') {
    return 'Otomatis: sebelum tanggal mulai event.';
  }
  if (status === 'Berlangsung') {
    return 'Otomatis: sedang dalam rentang tanggal event.';
  }
  return 'Otomatis: sudah melewati tanggal selesai event.';
}

/**
 * Menyelaraskan status pada objek EventRecord terhadap tanggal hari ini.
 * Mengembalikan referensi objek yang sama jika status sudah sesuai.
 */
export function applyAutoEventStatus(
  event: EventRecord,
  todayIso: string = getTodayIso(),
): EventRecord {
  const computed = computeEventStatus(event.date, event.endDate, todayIso);
  if (event.status === computed) return event;
  return { ...event, status: computed };
}
