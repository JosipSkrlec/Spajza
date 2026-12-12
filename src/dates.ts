export type ExpiryStatus = 'expired' | 'today' | 'soon' | 'ok' | 'none';

const pad = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(): string {
  return toISO(new Date());
}

/** Prihvaća 2026-12-31, 31.12.2026(.) i 31/12/2026 (ako je netko ručno upisao u tablicu). */
export function parseDate(s: string | undefined | null): Date | null {
  if (!s) return null;
  const t = String(s).trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})\.?$/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  return null;
}

export function normalizeDate(s: string): string {
  const d = parseDate(s);
  return d ? toISO(d) : '';
}

export function daysUntil(s: string): number | null {
  const d = parseDate(s);
  if (!d) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((d.getTime() - today.getTime()) / 86_400_000);
}

export function expiryStatus(s: string, warnDays: number): ExpiryStatus {
  const days = daysUntil(s);
  if (days === null) return 'none';
  if (days < 0) return 'expired';
  if (days === 0) return 'today';
  if (days <= warnDays) return 'soon';
  return 'ok';
}

export function dana(n: number): string {
  const a = Math.abs(n);
  return a % 10 === 1 && a % 100 !== 11 ? 'dan' : 'dana';
}

export function expiryLabel(s: string): string {
  const days = daysUntil(s);
  if (days === null) return 'Bez roka';
  if (days < -1) return `Isteklo prije ${-days} ${dana(days)}`;
  if (days === -1) return 'Isteklo jučer';
  if (days === 0) return 'Ističe danas';
  if (days === 1) return 'Ističe sutra';
  return `Još ${days} ${dana(days)}`;
}

export function formatDate(s: string): string {
  const d = parseDate(s);
  return d ? `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}.` : '';
}

export function addDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toISO(d);
}

export function addMonths(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return toISO(d);
}
