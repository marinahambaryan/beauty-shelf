import { daysUntil, expiresInLabel, expiresOn, sortLibrary, timeLeftLabel, type OwnershipStatus, type ProductCategory } from '@/domain/library';

/** How a Profile tab can be sorted. Your own order lives on the routine shelf on Home (D30). */
export type ProfileSort = 'added' | 'expiring' | 'name' | 'brand' | 'rating';
/** The orders that mean something on each tab: what you want isn't open or rated yet, and what's used up doesn't expire. */
export const PROFILE_SORTS: Record<OwnershipStatus, readonly ProfileSort[]> = {
  owned: ['added', 'expiring', 'name', 'brand', 'rating'],
  finished: ['added', 'name', 'brand', 'rating'],
  wishlist: ['added', 'name', 'brand'],
};
export const profileSortLabel: Record<ProfileSort, string> = {
  added: 'Recently added',
  expiring: 'Expiring soon',
  name: 'Name A–Z',
  brand: 'Brand A–Z',
  rating: 'My rating',
};
export const profileSortHint: Partial<Record<ProfileSort, string>> = {
  expiring: 'Opened products first',
};

/** What sorting and the list lines need from a library entry. */
export type ProfileItem = {
  id: string;
  name: string;
  brand: string;
  category: ProductCategory;
  rating: number | null;
  notes: string | null;
  ownershipStatus: OwnershipStatus;
  onList?: boolean;
  timesUsedUp?: number;
  finishedAt: string | null;
  openedOn: string | null;
  lastsMonths: number | null;
  packExpiresOn?: string | null;
  position: number | null;
  createdAt: string;
  updatedAt: string;
  /** When it arrived where it is now, and when it went on your list (D111; kept by the database). */
  movedInAt?: string | null;
  listedAt?: string | null;
};

/**
 * When a product arrived on this tab (D111): moved into Have, put on your list, used up. So
 * "Recently added" shows a product you just moved at the top, not where it first came in.
 */
export function arrivedOn(item: ProfileItem, tab?: OwnershipStatus): string {
  const moved = item.movedInAt ?? item.createdAt;
  if (tab === 'wishlist') return item.ownershipStatus === 'wishlist' ? moved : (item.listedAt ?? moved);
  if (tab === 'finished') return item.ownershipStatus === 'finished' ? moved : (item.finishedAt ?? moved);
  return moved;
}

/**
 * One tab's items in the chosen order. Custom: items you haven't placed yet (just added
 * or just moved here) first, newest first, then your order. Expiring: opened items by
 * best-before date, soonest first, then the rest by name.
 */
export function sortProfile<T extends ProfileItem>(items: readonly T[], sort: ProfileSort, tab?: OwnershipStatus): T[] {
  const copy = [...items];
  switch (sort) {
    case 'added':
      return copy.sort((a, b) => arrivedOn(b, tab).localeCompare(arrivedOn(a, tab)));
    case 'expiring': {
      const byName = sortLibrary(copy, 'name');
      const dated = byName
        .map((item) => ({ item, best: expiresOn(item.openedOn, item.lastsMonths, item.packExpiresOn ?? null) }))
        .filter((x): x is { item: T; best: string } => x.best !== null)
        .sort((a, b) => a.best.localeCompare(b.best))
        .map((x) => x.item);
      const rest = byName.filter((i) => !dated.includes(i));
      return [...dated, ...rest];
    }
    default:
      return sortLibrary(copy, sort);
  }
}

/** The first words of your note, short enough to write on the glass under a product. */
export function shelfNote(notes: string | null, max = 14): string | null {
  // The first line with anything on it, counted in whole characters: an emoji is never cut in half.
  const line = notes?.trim().split('\n')[0]?.trim();
  if (!line) return null;
  const letters = [...line];
  return letters.length <= max ? line : `${letters.slice(0, max - 1).join('').trimEnd()}…`;
}

const short = (date: string, now: Date) => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const sameYear = y === now.getFullYear();
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  });
};
const monthYear = (date: string) => {
  const [y, m] = date.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
};

/**
 * The small line under a product in Profile's list: what's worth knowing at a glance.
 * `warn` marks a best-before date within a month (or past), drawn darker.
 */
export function listLine(item: ProfileItem, now: Date = new Date(), tab: OwnershipStatus = item.ownershipStatus): { text: string; warn: boolean } {
  const note = shelfNote(item.notes, 22);
  const withNote = (text: string) => (note ? `${text} · “${note}”` : text);
  // Shown on a tab other than where it is now (D42): say where else it is.
  const times = Math.max(item.timesUsedUp ?? 0, item.ownershipStatus === 'finished' ? 1 : 0);
  if (tab === 'wishlist' && item.ownershipStatus !== 'wishlist') {
    return { text: item.ownershipStatus === 'owned' ? 'In Want · you have one now' : 'In Want · used up', warn: false };
  }
  if (tab === 'finished' && item.ownershipStatus !== 'finished') {
    return { text: `Used up ${times === 1 ? 'once' : `${times} times`} · ${item.ownershipStatus === 'owned' ? 'you have one now' : 'in Want'}`, warn: false };
  }
  if (item.ownershipStatus === 'finished') {
    const when = item.finishedAt ? `Used up ${short(item.finishedAt.slice(0, 10), now)}` : 'Used up';
    return { text: withNote(times > 1 ? `${when} · ×${times}` : when), warn: false };
  }
  if (item.ownershipStatus === 'wishlist') return { text: note ? `“${note}”` : '', warn: false };
  const best = expiresOn(item.openedOn, item.lastsMonths, item.packExpiresOn ?? null);
  if (best) {
    const days = daysUntil(best, now);
    if (days <= 30) {
      return { text: days < 0 ? `E${timeLeftLabel(days).slice(1)}` : expiresInLabel(days), warn: true };
    }
  }
  if (item.openedOn) {
    return { text: withNote(`Opened ${short(item.openedOn, now)}${best ? ` · best before ${monthYear(best)}` : ''}`), warn: false };
  }
  // It may be open: nobody said when. A date on the pack is still worth showing.
  return { text: withNote(best ? `Best before ${monthYear(best)}` : 'No opening date'), warn: false };
}

/** A tab's custom order after moving one item, from what's on screen now. */
export function moveId(ids: readonly string[], from: number, to: number): string[] {
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return next;
  next.splice(Math.max(0, Math.min(next.length, to)), 0, moved);
  return next;
}
