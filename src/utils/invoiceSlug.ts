import type { Order } from '../types';
import { formatInvoiceNumber } from '../components/InvoiceDocument';
import { APP_RESERVED_SLUGS, extractRouteFromLocation } from './appRoutes';

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildOrderSlug(
  order: Pick<Order, 'id' | 'code' | 'customerName'>,
  invoicePrefix: string,
): string {
  const invPart = slugify(formatInvoiceNumber(order.code, invoicePrefix)) || 'inv';
  const rawName = (order.customerName || '').trim();
  const namePart =
    rawName && rawName.toLowerCase() !== 'pelanggan umum'
      ? slugify(rawName).slice(0, 24).replace(/-+$/g, '')
      : '';
  const idTail = slugify(order.id).slice(-4);
  return [invPart, namePart, idTail].filter(Boolean).join('-');
}

export function getOrderInvoiceSlug(
  order: Pick<Order, 'id' | 'code' | 'customerName' | 'slug'>,
  invoicePrefix: string,
): string {
  return order.slug ? slugify(order.slug) : buildOrderSlug(order, invoicePrefix);
}

export function getPublicInvoiceUrl(
  order: Pick<Order, 'id' | 'code' | 'customerName' | 'slug'>,
  invoicePrefix: string,
): string {
  const slug = getOrderInvoiceSlug(order, invoicePrefix);
  return `${window.location.origin}/${slug}`;
}

const RESERVED_PREFIXES = ['/assets/', '/src/', '/@', '/node_modules/', '/.vite/'];

export function extractInvoiceSlugFromLocation(): string | null {
  const hash = window.location.hash;
  if (hash.startsWith('#invoice-')) {
    const id = decodeURIComponent(hash.slice('#invoice-'.length)).trim();
    return id || null;
  }

  const pathname = window.location.pathname || '/';
  if (pathname === '/' || pathname === '/index.html') {
    return null;
  }
  if (RESERVED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return null;
  }
  if (extractRouteFromLocation() !== null) {
    return null;
  }

  const segments = pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) return null;

  if (segments[0].toLowerCase() === 'invoice' && segments.length === 2) {
    const candidate = decodeURIComponent(segments[1]);
    return candidate && !candidate.includes('.') ? candidate : null;
  }

  if (segments.length === 1) {
    const candidate = decodeURIComponent(segments[0]);
    if (!candidate || candidate.includes('.')) return null;
    if (APP_RESERVED_SLUGS.has(candidate.toLowerCase())) return null;
    return candidate;
  }

  return null;
}

export function doesOrderMatchSlug(
  order: Order,
  slugOrId: string,
  invoicePrefix: string,
): boolean {
  const raw = slugOrId.trim().toLowerCase();
  const normalized = slugify(slugOrId);
  if (!raw && !normalized) return false;

  if (order.id.toLowerCase() === raw) return true;
  if (order.slug && order.slug.toLowerCase() === normalized) return true;
  if (slugify(order.code) === normalized) return true;
  if (slugify(formatInvoiceNumber(order.code, invoicePrefix)) === normalized) return true;
  if (buildOrderSlug(order, invoicePrefix) === normalized) return true;

  return false;
}
