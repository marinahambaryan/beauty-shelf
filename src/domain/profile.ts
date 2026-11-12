import { daysUntil, expiresOn, sortLibrary, timeLeftLabel, type OwnershipStatus, type ProductCategory } from '@/domain/library';

/** How a Profile tab can be sorted. "Custom" is your own order (D27). */
export type ProfileSort = 'custom' | 'added' | 'expiring' | 'name' | 'brand' | 'rating';
export const PROFILE_SORTS: readonly ProfileSort[] = ['custom', 'added', 'expiring', 'name', 'brand', 'rating'];
export const profileSortLabel: Record<ProfileSort, string> = {
  custom: 'Custom order',
  added: 'Recently added',
  expiring: 'Expiring soon',
  name: 'Name A–Z',
  brand: 'Brand A–Z',
  rating: 'My rating',
};
export const profileSortHint: Partial<Record<ProfileSort, string>> = {
  custom: 'Your drag-and-drop order',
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
  finishedAt: string | null;
  openedOn: string | null;
  lastsMonths: number | null;
  position: number | null;
  createdAt: string;
  updatedAt: string;
};

const newestFirst = (a: ProfileItem, b: ProfileItem) => b.createdAt.localeCompare(a.createdAt);

/**
 * One tab's items in the chosen order. Custom: items you haven't placed yet (just added
 * or just moved here) first, newest first, then your order. Expiring: opened items by
 * best-before date, soonest first, then the rest by name.
 */
export function sortProfile<T extends ProfileItem>(items: readonly T[], sort: ProfileSort): T[] {
  const copy = [...items];
  switch (sort) {
    case 'custom':
      return copy.sort((a, b) => {
        if (a.position === null || b.position === null) {
          if (a.position === b.position) return newestFirst(a, b);
          return a.position === null ? -1 : 1;
        }
        return a.position - b.position || newestFirst(a, b);
      });
    case 'added':
      return copy.sort(newestFirst);
    case 'expiring': {
      const byName = sortLibrary(copy, 'name');
      const dated = byName
        .map((item) => ({ item, best: expiresOn(item.openedOn, item.lastsMonths) }))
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
  const line = notes?.split('\n')[0]?.trim();
  if (!line) return null;
  return line.length <= max ? line : `${line.slice(0, max - 1).trimEnd()}…`;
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
export function listLine(item: ProfileItem, now: Date = new Date()): { text: string; warn: boolean } {
  const note = shelfNote(item.notes, 22);
  const withNote = (text: string) => (note ? `${text} · “${note}”` : text);
  if (item.ownershipStatus === 'finished') {
    return { text: withNote(item.finishedAt ? `Used up ${short(item.finishedAt.slice(0, 10), now)}` : 'Used up'), warn: false };
  }
  if (item.ownershipStatus === 'wishlist') return { text: note ? `“${note}”` : '', warn: false };
  const best = expiresOn(item.openedOn, item.lastsMonths);
  if (best) {
    const days = daysUntil(best, now);
    if (days <= 30) {
      const left = timeLeftLabel(days);
      return { text: left.startsWith('expired') ? `E${left.slice(1)}` : `Expires in ${left.replace(' left', '')}`, warn: true };
    }
  }
  if (item.openedOn) {
    return { text: withNote(`Opened ${short(item.openedOn, now)}${best ? ` · best before ${monthYear(best)}` : ''}`), warn: false };
  }
  return { text: withNote('Not opened yet'), warn: false };
}

/** A tab's custom order after moving one item, from what's on screen now. */
export function moveId(ids: readonly string[], from: number, to: number): string[] {
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return next;
  next.splice(Math.max(0, Math.min(next.length, to)), 0, moved);
  return next;
}
