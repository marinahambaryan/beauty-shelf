import { todayISO } from './library';

/** The "about when?" stops (D67), in days before today. */
export const WHEN_STOPS = [
  { days: 0, label: 'Today' },
  { days: 3, label: '3 days' },
  { days: 7, label: '1 wk' },
  { days: 14, label: '2 wk' },
  { days: 30, label: '1 mo' },
  { days: 60, label: '2 mo' },
  { days: 90, label: '3 mo' },
  { days: 180, label: '6 mo' },
] as const;

const parse = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
};

/** The date `days` before today, as YYYY-MM-DD. */
export const daysAgoISO = (days: number, now = new Date()) =>
  todayISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));

/** Whole days from a YYYY-MM-DD date to today (0 for today, negative for the future). */
export function daysAgo(iso: string, now = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((today.getTime() - parse(iso).getTime()) / 86_400_000);
}

/** Words for a date that's usually recent: "Today", "Yesterday", or "9 Nov 2026". */
export function whenLabel(iso: string, now = new Date()): string {
  const n = daysAgo(iso, now);
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  return parse(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * One month as calendar rows, Monday first: each cell is a YYYY-MM-DD date or null for the
 * blanks before the 1st and after the last day.
 */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) cells.push(todayISO(new Date(year, month, d)));
  while (cells.length % 7) cells.push(null);
  const rows: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}
