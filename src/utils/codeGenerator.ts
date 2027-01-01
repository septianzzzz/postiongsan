export const SYSTEM_CODE_PREFIXES = {
  posOrder: 'ORD',
  inputOrder: 'PSN',
  eventOrder: 'EVT',
  invoice: 'INV',
  menu: 'MN',
  package: 'PK',
} as const;

export interface CodeCounters {
  lastOrderSeq: number;
  lastMenuSeq: number;
  lastPackageSeq: number;
}

export const INITIAL_CODE_COUNTERS: CodeCounters = {
  lastOrderSeq: 0,
  lastMenuSeq: 0,
  lastPackageSeq: 0,
};

export function extractNumericSuffix(code?: string): number {
  const raw = (code || '').trim();
  if (!raw) return 0;
  const match = raw.match(/(\d+)\s*$/);
  if (!match) return 0;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function extractOrderPrefix(
  code?: string,
  fallback: string = SYSTEM_CODE_PREFIXES.posOrder,
): string {
  const raw = (code || '').trim().toUpperCase();
  if (!raw) return fallback;
  const dashIdx = raw.indexOf('-');
  if (dashIdx > 0) {
    return raw.slice(0, dashIdx).replace(/[^A-Z0-9]/g, '') || fallback;
  }
  return fallback;
}

export function formatSequenceCode(prefix: string, seq: number, minDigits = 4): string {
  const cleanPrefix = (prefix || 'ORD').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'ORD';
  const safeSeq = Math.max(1, Math.floor(seq));
  return `${cleanPrefix}-${String(safeSeq).padStart(minDigits, '0')}`;
}

export function getMaxSequenceFromCodes(items: Array<{ code?: string }>): number {
  return items.reduce((max, item) => Math.max(max, extractNumericSuffix(item.code)), 0);
}

export function generateUniqueMenuCode(
  existingItems: Array<{ code?: string }>,
  lastSeq = 0,
): string {
  const usedCodes = new Set(
    existingItems.map((item) => (item.code || '').trim().toUpperCase()).filter(Boolean),
  );
  const maxExisting = getMaxSequenceFromCodes(existingItems);
  let seq = Math.max(maxExisting, lastSeq, 0) + 1;
  while (usedCodes.has(formatSequenceCode(SYSTEM_CODE_PREFIXES.menu, seq, 3))) {
    seq += 1;
  }
  return formatSequenceCode(SYSTEM_CODE_PREFIXES.menu, seq, 3);
}

export function generateUniquePackageCode(
  existingPackages: Array<{ code?: string }>,
  lastSeq = 0,
): string {
  const usedCodes = new Set(
    existingPackages.map((pkg) => (pkg.code || '').trim().toUpperCase()).filter(Boolean),
  );
  const maxExisting = getMaxSequenceFromCodes(existingPackages);
  let seq = Math.max(maxExisting, lastSeq, 0) + 1;
  while (usedCodes.has(formatSequenceCode(SYSTEM_CODE_PREFIXES.package, seq, 3))) {
    seq += 1;
  }
  return formatSequenceCode(SYSTEM_CODE_PREFIXES.package, seq, 3);
}

export function generateUniqueOrderCode(
  prefix: string,
  existingOrders: Array<{ code?: string }>,
  lastSeq = 0,
): string {
  const usedCodes = new Set(
    existingOrders.map((ord) => (ord.code || '').trim().toUpperCase()).filter(Boolean),
  );
  const usedSuffixNumbers = new Set(
    existingOrders.map((ord) => extractNumericSuffix(ord.code)).filter((n) => n > 0),
  );
  const maxExisting = getMaxSequenceFromCodes(existingOrders);
  let seq = Math.max(maxExisting, lastSeq, 0) + 1;
  while (
    usedCodes.has(formatSequenceCode(prefix, seq, 4)) ||
    usedSuffixNumbers.has(seq)
  ) {
    seq += 1;
  }
  return formatSequenceCode(prefix, seq, 4);
}
