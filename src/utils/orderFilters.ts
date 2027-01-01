import type { GlobalSettings, Order } from '../types';

export function isPosTransaction(order: Order, settings: GlobalSettings): boolean {
  if (order.source === 'pos') return true;
  if (order.source === 'input_pesanan') return false;
  if (order.paymentType !== undefined || order.shippingFee !== undefined) return false;
  if (order.amountPaid !== undefined || order.change !== undefined) return true;
  const inputPrefix = (settings.orderInputCodePrefix || 'PSN').trim().toUpperCase();
  if (inputPrefix && order.code.toUpperCase().startsWith(`${inputPrefix}-`)) return false;
  return true;
}

export type RekapMenuTxFilter = 'semua' | 'harian' | 'event' | 'pesanan';

export function matchesTxFilter(
  order: Order,
  txFilter: RekapMenuTxFilter,
  settings: GlobalSettings,
): boolean {
  if (txFilter === 'semua') return true;
  if (txFilter === 'event') return Boolean(order.eventId);
  if (txFilter === 'harian') return isPosTransaction(order, settings) && !order.eventId;
  return !isPosTransaction(order, settings) && !order.eventId;
}

export function formatTxFilterLabel(txFilter: RekapMenuTxFilter): string {
  if (txFilter === 'harian') return 'Harian (POS)';
  if (txFilter === 'event') return 'Event';
  if (txFilter === 'pesanan') return 'Pesanan';
  return 'Semua';
}
