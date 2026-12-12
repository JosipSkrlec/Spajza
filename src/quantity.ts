/**
 * Quantity = amount + unit. It is stored in the sheet as plain text, so old free-text values keep working:
 * pieces are stored as a bare number ("2"), other units as "<amount> <unit>" ("500 g", "1,5 l").
 */
export const UNITS = ['kom', 'g', 'dag', 'kg', 'ml', 'l'] as const;
export type Unit = (typeof UNITS)[number];

/** How much the − / + buttons change the amount, per unit. */
const STEP: Record<Unit, number> = { kom: 1, g: 100, dag: 10, kg: 0.5, ml: 100, l: 0.5 };

/** Amount + unit, or null if the text is not in that form (e.g. "6 x 1,5 l", "half a pack"). */
export function tryParseQuantity(q: string): { amount: string; unit: Unit } | null {
  const m = q.trim().match(/^(\d+(?:[.,]\d+)?)\s*(kom|g|dag|kg|ml|l)?\.?$/i);
  return m ? { amount: m[1], unit: (m[2] ?? 'kom').toLowerCase() as Unit } : null;
}

export function parseQuantity(q: string): { amount: string; unit: Unit } {
  return tryParseQuantity(q) ?? { amount: q.trim(), unit: 'kom' }; // free text from older versions
}

export function formatQuantity(amount: string, unit: Unit): string {
  const a = amount.trim();
  if (!a) return '';
  return unit === 'kom' ? a : `${a} ${unit}`;
}

/** Amount after pressing − (dir = -1) or + (dir = 1); unchanged if the amount is not a number. */
export function stepAmount(amount: string, unit: Unit, dir: 1 | -1, locale: string): string {
  const t = amount.trim();
  const n = t === '' ? 0 : Number(t.replace(',', '.'));
  if (!Number.isFinite(n)) return amount;
  const step = STEP[unit];
  const next = Math.max(step, Math.round((n + dir * step) * 100) / 100);
  return next.toLocaleString(locale, { maximumFractionDigits: 2, useGrouping: false });
}

/** Quantity as shown on a card: a bare number gets the "pieces" label. */
export function displayQuantity(q: string, pcsLabel: string): string {
  return /^\d+$/.test(q.trim()) ? `${q.trim()} ${pcsLabel}` : q;
}
