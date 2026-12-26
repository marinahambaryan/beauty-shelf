import type { ProductEvent } from './events';
import { monthsIn, todayISO, type OwnershipStatus } from './library';
import { groupSame } from './my-shelf';
import { usedUpCount } from './places';

/** What Empties needs from a library entry. */
export type Emptied = {
  id: string;
  catalogueVariantId: string | null;
  brand: string;
  name: string;
  variant: string | null;
  ownershipStatus: OwnershipStatus;
  onList: boolean;
  timesUsedUp: number;
  finishedAt: string | null;
  openedOn: string | null;
  archivedAt: string | null;
};

/** One you used up (D127). A product you finished twice has two. */
export type Empty<T> = {
  key: string;
  entry: T;
  /** 1 for the first of this product you used up, 2 for the second… */
  nth: number;
  openedOn: string | null;
  usedUpOn: string | null;
  /** How long it lasted; null when either date isn't known. */
  days: number | null;
  /** The line in your history that says so. */
  eventId: string | null;
  /** It can go back to Have: the latest one of an entry that's in Empties now. */
  canPutBack: boolean;
};

const dayOf = (at: string) => todayISO(new Date(at));
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/**
 * Every one you used up, newest first. How many is the database's count; when each was opened and
 * finished comes from your history, and for the latest one from the dates on the product, which
 * you can correct. Archiving a product doesn't take back the ones you finished before.
 */
export function emptiesOf<T extends Emptied>(entries: readonly T[], events: readonly ProductEvent[]): Empty<T>[] {
  const byItem = new Map<string, ProductEvent[]>();
  for (const e of [...events].sort((a, b) => a.at.localeCompare(b.at))) byItem.set(e.libraryItemId, [...(byItem.get(e.libraryItemId) ?? []), e]);

  const out: Empty<T>[] = [];
  for (const group of groupSame(entries).values()) {
    const mine = group.flatMap((entry): Empty<T>[] => {
      const count = usedUpCount(entry);
      if (!count) return [];
      const history = byItem.get(entry.id) ?? [];
      const ends = history.filter((e) => e.type === 'finished' || (e.type === 'added' && e.to === 'finished'));
      const opens = history.filter((e) => e.type === 'opened' && e.openedOn);
      return Array.from({ length: count }, (_, i) => {
        const last = i === count - 1;
        const at = ends.length - count + i;
        const end = ends[at];
        const before = ends[at - 1]?.at ?? '';
        const opened = end ? opens.filter((o) => o.at > before && o.at <= end.at).pop()?.openedOn : undefined;
        const usedUpOn = (last ? entry.finishedAt?.slice(0, 10) : null) ?? (end ? dayOf(end.at) : null);
        // Its own date while it's in Empties; once you got a new one, that date is the new one's.
        const openedOn = (last && entry.ownershipStatus === 'finished' ? entry.openedOn : null) ?? opened ?? null;
        const days = usedUpOn && openedOn ? daysBetween(openedOn, usedUpOn) : 0;
        return {
          key: `${entry.id}:${i}`,
          entry,
          nth: 0,
          openedOn,
          usedUpOn,
          days: days > 0 ? days : null,
          eventId: end?.id ?? null,
          canPutBack: last && entry.ownershipStatus === 'finished' && !entry.archivedAt,
        };
      });
    });
    mine.sort((a, b) => (a.usedUpOn ?? '').localeCompare(b.usedUpOn ?? ''));
    out.push(...mine.map((e, i) => ({ ...e, nth: i + 1 })));
  }
  return out.sort((a, b) => (b.usedUpOn ?? '').localeCompare(a.usedUpOn ?? '') || b.nth - a.nth);
}

/** "3 days", "11 weeks", "8 months": the unit you'd say it in. */
export function lastedLabel(days: number): string {
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`;
  if (days < 183) return `${Math.round(days / 7)} weeks`;
  return `${monthsIn(days)} months`;
}

/** "1st", "2nd", "3rd", "11th". */
export function ordinal(n: number): string {
  const tens = n % 100;
  const end = tens > 10 && tens < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${end}`;
}

/** "2026-12" and what you finished then; the ones without a date last, under "". */
export function emptiesByMonth<T>(empties: readonly Empty<T>[]): { month: string; items: Empty<T>[] }[] {
  const months = new Map<string, Empty<T>[]>();
  for (const e of empties) {
    const month = e.usedUpOn?.slice(0, 7) ?? '';
    months.set(month, [...(months.get(month) ?? []), e]);
  }
  return [...months].map(([month, items]) => ({ month, items }));
}

/** How long one usually lasts: the middle one, so one forgotten jar doesn't stretch it. Null without dates. */
export function usuallyLasts(empties: readonly Pick<Empty<unknown>, 'days'>[]): number | null {
  const known = empties.flatMap((e) => (e.days ? [e.days] : [])).sort((a, b) => a - b);
  if (!known.length) return null;
  const mid = Math.floor(known.length / 2);
  return known.length % 2 ? known[mid]! : Math.round((known[mid - 1]! + known[mid]!) / 2);
}

/** How long each lasted, by the line in the history that says it was used up, for the Diary. */
export const lastedByEvent = (empties: readonly Empty<unknown>[]): Map<string, string> =>
  new Map(empties.flatMap((e) => (e.eventId && e.days ? [[e.eventId, lastedLabel(e.days)] as const] : [])));
