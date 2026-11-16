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

export type Sticker = { kind: 'have' | 'list' | 'usedUp' | 'archived'; label: string };

/** The stickers on the product's photo, in that order: HAVE, ON YOUR LIST, USED UP ×2. */
export function stickersOf(e: Placed): Sticker[] {
  if (e.archivedAt) {
    const reason = e.archiveReason ? ` · ${archiveReasonLabel[e.archiveReason].toUpperCase()}` : '';
    return [{ kind: 'archived', label: `ARCHIVED${reason}` }];
  }
  const out: Sticker[] = [];
  if (e.ownershipStatus === 'owned') out.push({ kind: 'have', label: 'HAVE' });
  if (onYourList(e)) out.push({ kind: 'list', label: 'ON YOUR LIST' });
  const n = usedUpCount(e);
  if (n > 0) out.push({ kind: 'usedUp', label: n > 1 ? `USED UP ×${n}` : 'USED UP' });
  return out;
}

/** The same, in words for screen readers: "You have it, it's on your list, used up 2 times". */
export function placesSentence(e: Placed): string {
  if (e.archivedAt) return 'Archived';
  const n = usedUpCount(e);
  return [
    e.ownershipStatus === 'owned' ? 'You have it' : null,
    onYourList(e) ? 'on your list' : null,
    n > 0 ? `used up ${n === 1 ? 'once' : `${n} times`}` : null,
  ]
    .filter(Boolean)
    .join(', ');
}
