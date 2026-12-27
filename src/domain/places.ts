import { archiveReasonLabel, type ArchiveReason, type OwnershipStatus } from './library';

/**
 * A product can be in several places at once (D42): you have one now, it's on your list to
 * buy again, and you've used it up twice before. Where it *is* stays its status; the list
 * flag and the used-up count add the rest. Archived products are in none of them.
 */
export type Placed = {
  ownershipStatus: OwnershipStatus;
  onList: boolean;
  timesUsedUp: number;
  archivedAt?: string | null;
  archiveReason?: ArchiveReason | null;
};

export const usedUpCount = (e: Placed) => Math.max(e.timesUsedUp, e.ownershipStatus === 'finished' ? 1 : 0);
export const onYourList = (e: Placed) => e.ownershipStatus === 'wishlist' || e.onList;

/** Whether the product shows on this Profile tab. */
export function isIn(e: Placed, place: OwnershipStatus): boolean {
  if (e.archivedAt) return false;
  if (place === 'owned') return e.ownershipStatus === 'owned';
  if (place === 'wishlist') return onYourList(e);
  return usedUpCount(e) > 0;
}

/**
 * What "Remove from your products?" says goes with it. A product you used up leaves Empties too:
 * it's one product in several places (D42), not a copy in each. One you added that isn't public
 * yet can't be found in search afterwards, so it says so.
 */
export function removeBody(
  e: Placed & { notes: string | null; rating: number | null; source?: 'catalog' | 'personal'; productIsPublic?: boolean | null },
  /** It stands on Home's shelf: only then is there a place to lose. */
  onShelf: boolean,
): string {
  const hidden = e.source === 'personal' && !e.productIsPublic;
  const used = usedUpCount(e) > 0;
  const leaves = [used ? 'Empties' : null, onShelf ? 'your routine' : null].filter(Boolean).join(' and ');
  return [
    e.notes || e.rating ? 'Your notes and rating go too.' : null,
    leaves ? `It leaves ${leaves} too${used ? ', and its used-up count goes' : ''}.` : null,
    hidden
      ? 'It isn’t in search yet, so to have it back you’d add it again.'
      : 'It stays in Beauty Shelf, and a review you shared stays.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** The same for one of several (D127): what you keep of the product is said first. */
export function removeOneBody(e: { notes: string | null; rating: number | null }, onShelf: boolean): string {
  return ['The others you have of it stay.', e.notes ? 'This one’s note and dates go.' : 'This one’s dates go.', onShelf ? 'It leaves your routine too.' : null].filter(Boolean).join(' ');
}

export type Sticker = { kind: 'have' | 'list' | 'usedUp' | 'archived'; label: string };

/** The stickers on the product's photo, in that order: HAVE, WANT, USED UP ×2 (D59). */
export function stickersOf(e: Placed): Sticker[] {
  if (e.archivedAt) {
    const reason = e.archiveReason ? ` · ${archiveReasonLabel[e.archiveReason].toUpperCase()}` : '';
    return [{ kind: 'archived', label: `ARCHIVED${reason}` }];
  }
  const out: Sticker[] = [];
  if (e.ownershipStatus === 'owned') out.push({ kind: 'have', label: 'HAVE' });
  if (onYourList(e)) out.push({ kind: 'list', label: 'WANT' });
  const n = usedUpCount(e);
  if (n > 0) out.push({ kind: 'usedUp', label: n > 1 ? `USED UP ×${n}` : 'USED UP' });
  return out;
}

/** The same, in words for screen readers: "You have it, in Want, used up 2 times". */
export function placesSentence(e: Placed): string {
  if (e.archivedAt) return 'Archived';
  const n = usedUpCount(e);
  return [
    e.ownershipStatus === 'owned' ? 'You have it' : null,
    onYourList(e) ? 'in Want' : null,
    n > 0 ? `used up ${n === 1 ? 'once' : `${n} times`}` : null,
  ]
    .filter(Boolean)
    .join(', ');
}
