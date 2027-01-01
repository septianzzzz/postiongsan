import type { Order, TableRecord, TableStatus } from '../types';

export const RESERVATION_LOCK_LEAD_MS = 2 * 60 * 60 * 1000; // 2 jam sebelum jam reservasi

export function normalizeTableNumber(value: string | undefined): string {
  return (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function parseOrderDateTimeMs(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  let hh = 0;
  let mm = 0;
  if (timeStr && /^\d{2}:\d{2}/.test(timeStr)) {
    const parts = timeStr.slice(0, 5).split(':').map(Number);
    if (Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      hh = parts[0];
      mm = parts[1];
    }
  }
  const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
  const ms = dt.getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function isOrderBlockingNow(
  ord: Order,
  nowMs: number = Date.now(),
  leadMs: number = RESERVATION_LOCK_LEAD_MS,
): boolean {
  if (ord.orderType !== 'dine_in') return false;
  if (ord.status !== 'Menunggu' && ord.status !== 'Diproses') return false;
  const scheduledMs = parseOrderDateTimeMs(ord.date, ord.time);
  if (scheduledMs === null) return true;
  // Masih bisa dipilih sampai 2 jam sebelum jam pesanan / reservasi
  return scheduledMs - nowMs <= leadMs;
}

export interface TableOccupancyInfo {
  status: TableStatus;
  unavailable: boolean;
  label: string;
  by?: string;
  note?: string;
  activeOrder?: Order;
}

export function getTableOccupancy(
  table: TableRecord,
  orders: Order[],
  nowMs: number = Date.now(),
): TableOccupancyInfo {
  const targetNorm = normalizeTableNumber(table.number);

  const isLinkedToTable = (ord: Order) =>
    ord.id === table.activeOrderId ||
    (targetNorm !== '' && normalizeTableNumber(ord.tableNumber) === targetNorm);

  // Cari pesanan dine_in aktif yang sudah masuk jendela kunci (<= 2 jam sebelum jam pesanan atau sudah berjalan)
  const linkedBlockingOrder = orders.find(
    (ord) => isLinkedToTable(ord) && isOrderBlockingNow(ord, nowMs),
  );

  // Cek apakah table.activeOrderId menunjuk ke pesanan yang sudah ada di data (misal pesanan besok / selesai)
  const linkedDocOrder = table.activeOrderId
    ? orders.find((ord) => ord.id === table.activeOrderId)
    : undefined;

  if (linkedBlockingOrder) {
    const isReservationStatus = table.status === 'reservasi';
    const by = linkedBlockingOrder.customerName || table.reservedBy?.trim();
    const note =
      table.activeOrderId === linkedBlockingOrder.id && table.reservedNote?.trim()
        ? table.reservedNote.trim()
        : `Pesanan ${linkedBlockingOrder.code}`;
    const detail = [by, note].filter(Boolean).join(' · ');
    return {
      status: isReservationStatus ? 'reservasi' : 'dipesan',
      unavailable: true,
      label: isReservationStatus
        ? detail
          ? `Reservasi (${detail})`
          : 'Reservasi'
        : detail
        ? `Dipesan (${detail})`
        : 'Dipesan',
      by: by || undefined,
      note: note || undefined,
      activeOrder: linkedBlockingOrder,
    };
  }

  // Jika status di dokumen meja berasal dari pesanan yang waktunya masih > 2 jam ke depan (misal besok)
  // atau sudah selesai/dibatalkan, meja tetap dianggap tersedia untuk dipilih
  if (linkedDocOrder && !isOrderBlockingNow(linkedDocOrder, nowMs)) {
    return {
      status: 'tersedia',
      unavailable: false,
      label: 'Tersedia',
    };
  }

  // Jika meja ditandai reservasi secara manual (tidak terkait pesanan mendatang)
  if (table.status === 'reservasi') {
    const by = table.reservedBy?.trim();
    const note = table.reservedNote?.trim();
    const detail = [by, note].filter(Boolean).join(' · ');
    return {
      status: 'reservasi',
      unavailable: true,
      label: detail ? `Reservasi (${detail})` : 'Reservasi',
      by: by || undefined,
      note: note || undefined,
    };
  }

  // Jika meja ditandai dipesan secara manual (tidak terkait pesanan mendatang)
  if (table.status === 'dipesan') {
    const by = table.reservedBy?.trim();
    const note = table.reservedNote?.trim();
    const detail = [by, note].filter(Boolean).join(' · ');
    return {
      status: 'dipesan',
      unavailable: true,
      label: detail ? `Dipesan (${detail})` : 'Dipesan',
      by: by || undefined,
      note: note || undefined,
    };
  }

  return {
    status: 'tersedia',
    unavailable: false,
    label: 'Tersedia',
  };
}

export function sortTablesNaturally(tables: TableRecord[]): TableRecord[] {
  return [...tables].sort((a, b) =>
    a.number.localeCompare(b.number, 'id', { numeric: true, sensitivity: 'base' }),
  );
}
