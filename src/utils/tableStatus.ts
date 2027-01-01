import type { Order, TableRecord, TableStatus } from '../types';

export function normalizeTableNumber(value: string | undefined): string {
  return (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface TableOccupancyInfo {
  status: TableStatus;
  unavailable: boolean;
  label: string;
  by?: string;
  note?: string;
  activeOrder?: Order;
}

export function getTableOccupancy(table: TableRecord, orders: Order[]): TableOccupancyInfo {
  const targetNorm = normalizeTableNumber(table.number);

  // Cari pesanan dine_in aktif (Menunggu / Diproses) yang menggunakan nomor meja ini
  const linkedActiveOrder = orders.find(
    (ord) =>
      ord.orderType === 'dine_in' &&
      (ord.status === 'Menunggu' || ord.status === 'Diproses') &&
      (ord.id === table.activeOrderId ||
        (targetNorm !== '' && normalizeTableNumber(ord.tableNumber) === targetNorm)),
  );

  // Jika meja sedang ditandai reservasi secara manual
  if (table.status === 'reservasi') {
    const by = table.reservedBy?.trim() || linkedActiveOrder?.customerName;
    const note = table.reservedNote?.trim();
    const detail = [by, note].filter(Boolean).join(' · ');
    return {
      status: 'reservasi',
      unavailable: true,
      label: detail ? `Reservasi (${detail})` : 'Reservasi',
      by: by || undefined,
      note: note || undefined,
      activeOrder: linkedActiveOrder,
    };
  }

  // Jika meja sedang ditandai dipesan secara manual / oleh transaksi POS, atau ada pesanan aktif
  if (table.status === 'dipesan' || linkedActiveOrder) {
    const by = table.reservedBy?.trim() || linkedActiveOrder?.customerName;
    const note =
      table.reservedNote?.trim() ||
      (linkedActiveOrder ? `Pesanan ${linkedActiveOrder.code}` : undefined);
    const detail = [by, note].filter(Boolean).join(' · ');
    return {
      status: 'dipesan',
      unavailable: true,
      label: detail ? `Dipesan (${detail})` : 'Dipesan',
      by: by || undefined,
      note: note || undefined,
      activeOrder: linkedActiveOrder,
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
