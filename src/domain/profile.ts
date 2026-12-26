import { expiresOn, sortLibrary, type OwnershipStatus, type ProductCategory } from '@/domain/library';

/** How your products can be sorted. Your own order lives on the routine shelf on My shelf (D30). */
export type ProfileSort = 'added' | 'expiring' | 'name' | 'brand' | 'rating';
/** What sorting needs from a library entry. */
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

/** A tab's custom order after moving one item, from what's on screen now. */
export function moveId(ids: readonly string[], from: number, to: number): string[] {
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return next;
  next.splice(Math.max(0, Math.min(next.length, to)), 0, moved);
  return next;
}
