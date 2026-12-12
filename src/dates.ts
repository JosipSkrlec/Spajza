export type ExpiryStatus = 'expired' | 'today' | 'soon' | 'ok' | 'none';

const pad = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(): string {
  return toISO(new Date());
}

/** Accepts 2026-12-31, 31.12.2026(.) and 31/12/2026 (in case someone typed it into the sheet by hand). */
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

export function plural(n: number, word: string): string {
  return `${n} ${word}${Math.abs(n) === 1 ? '' : 's'}`;
}

export function expiryLabel(s: string): string {
  const days = daysUntil(s);
  if (days === null) return 'No expiry date';
  if (days < -1) return `Expired ${plural(-days, 'day')} ago`;
  if (days === -1) return 'Expired yesterday';
  if (days === 0) return 'Expires today';
  if (days === 1) return 'Expires tomorrow';
  return `${plural(days, 'day')} left`;
}

export function formatDate(s: string): string {
  const d = parseDate(s);
  return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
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
