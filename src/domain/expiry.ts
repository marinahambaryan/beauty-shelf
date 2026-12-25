import type { ProductCategory } from '@/domain/library';

/** The periods on the wheel, as printed in the open-jar symbol ("12M"). Anything else is typed. */
export const JAR_MONTHS = [3, 6, 9, 12, 18, 24, 36] as const;

/**
 * What the open-jar symbol usually says for this kind of product, from its name and
 * category, so the form can start there (D50). Null when we can't tell: better to ask
 * than to guess wrong.
 */
export function usualLasts(category: ProductCategory, name: string): { months: number; kind: string } | null {
  const n = name.toLowerCase();
  if (/mascara|eyeliner|\bliner\b|kohl/.test(n)) return { months: 6, kind: 'mascara and liner' };
  if (category === 'fragrance' || /parfum|perfume|eau de|cologne/.test(n)) return { months: 36, kind: 'perfume' };
  if (/\bspf\b|sunscreen|\bsun\b/.test(n)) return { months: 12, kind: 'sunscreen' };
  if (/lipstick|lip balm|gloss|lip\b/.test(n)) return { months: 18, kind: 'lip products' };
  if (/foundation|concealer|primer/.test(n)) return { months: 12, kind: 'foundation and concealer' };
  if (/cream|serum|lotion|balm|moistur|cleanser|toner|essence|gel|oil/.test(n)) return { months: 12, kind: 'creams' };
  if (category === 'skincare') return { months: 12, kind: 'skincare' };
  if (category === 'haircare' || category === 'body') return { months: 12, kind: category === 'body' ? 'body care' : 'hair care' };
  return null;
}

/** "EXP 05/2028" as a date: the last day of that month, YYYY-MM-DD. */
export function packDateOf(year: number, month: number): string {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
}

/** The month and year a stored pack date stands for (month 1–12). */
export function packParts(iso: string): { year: number; month: number } {
  const [y, m] = iso.split('-').map(Number) as [number, number];
  return { year: y, month: m };
}

/**
 * The years on the pack-date wheel: five back, for the forgotten ones at the back of a drawer, to
 * ten ahead; further when the saved date is outside that.
 */
export function packYears(saved: string | null, now = new Date()): number[] {
  const y = saved ? packParts(saved).year : now.getFullYear();
  const first = Math.min(now.getFullYear() - 5, y);
  const last = Math.max(now.getFullYear() + 10, y);
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

/** "May 2028". */
export function packLabel(iso: string): string {
  const { year, month } = packParts(iso);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}
