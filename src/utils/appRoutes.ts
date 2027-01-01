import type { RouteKey } from '../types';

export const APP_ROUTE_KEYS: RouteKey[] = [
  'dashboard',
  'pos',
  'input-pesanan',
  'rekap-harian',
  'rekap-event',
  'rekap-pesanan',
  'rekap-menu',
  'rekap-paket',
  'menu-makanan',
  'paket',
  'pelanggan',
  'lain-bahan',
  'lain-kalender',
  'lain-perlengkapan',
  'pengaturan-global',
  'pengaturan-pos',
  'pengaturan-meja',
  'pengaturan-pesanan',
  'pengaturan-event',
  'pengaturan-invoice',
  'pengaturan-menu',
  'pengaturan-bahan',
  'pengaturan-perlengkapan',
  'pengaturan-user',
  'pengaturan-role',
  'pengaturan-database',
];

const ROUTE_KEY_SET = new Set<string>(APP_ROUTE_KEYS);

export const APP_RESERVED_SLUGS = new Set<string>([
  'login',
  'setup-awal',
  'invoice',
  ...APP_ROUTE_KEYS,
]);

export function extractRouteFromLocation(): RouteKey | null {
  const pathname = (window.location.pathname || '/').toLowerCase();
  const segments = pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) return null;

  if (segments.length === 1 && ROUTE_KEY_SET.has(segments[0])) {
    return segments[0] as RouteKey;
  }

  if (segments.length === 2) {
    const joined = `${segments[0]}-${segments[1]}`;
    if (ROUTE_KEY_SET.has(joined)) {
      return joined as RouteKey;
    }
  }

  return null;
}

export function isLoginLocation(): boolean {
  const pathname = (window.location.pathname || '/').toLowerCase().replace(/\/+$/, '');
  return pathname === '/login';
}

export function syncAppUrl(slugPath: string, replace = false): void {
  const normalized = slugPath.startsWith('/') ? slugPath : `/${slugPath}`;
  const current = `${window.location.pathname}${window.location.hash}`;
  if (current === normalized) return;

  try {
    if (replace) {
      window.history.replaceState({}, '', normalized);
    } else {
      window.history.pushState({}, '', normalized);
    }
  } catch {
    // Abaikan jika browser membatasi history API
  }
}
