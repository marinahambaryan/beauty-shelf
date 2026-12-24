import { newOnePatch, todayISO, type ItemPatch, type OwnershipStatus, type UsageStatus } from './library';
import { onYourList, type Placed } from './places';

/**
 * Swipe a product left on Profile (D110): the actions behind it, per tab. Swiping only shows
 * them; nothing happens until one is tapped. Each is the same change the product page makes.
 */
export type SwipeKey = 'usedUp' | 'want' | 'gotIt' | 'removeFromWant' | 'buyAgain';
export type SwipeAction = {
  key: SwipeKey;
  label: string;
  icon: 'empties' | 'want' | 'have' | 'minus';
  /** The main one is drawn dark, at the far right. */
  main: boolean;
};

type Swipeable = Placed & { finishedAt?: string | null };

export function swipeActions(e: Swipeable, tab: OwnershipStatus): SwipeAction[] {
  if (e.archivedAt) return [];
  if (tab === 'owned') {
    return [
      ...(onYourList(e) ? [] : [{ key: 'want', label: 'Want', icon: 'want', main: false } as const]),
      { key: 'usedUp', label: 'Used up', icon: 'empties', main: true },
    ];
  }
  if (tab === 'wishlist') {
    return [
      { key: 'removeFromWant', label: 'Remove', icon: 'minus', main: false },
      ...(e.ownershipStatus === 'owned' ? [] : [{ key: 'gotIt', label: 'Got it', icon: 'have', main: true } as const]),
    ];
  }
  // Empties: buy it again, or you already have another one.
  return [
    ...(e.ownershipStatus === 'finished' ? [{ key: 'gotIt', label: 'Got it', icon: 'have', main: false } as const] : []),
    ...(onYourList(e) ? [] : [{ key: 'buyAgain', label: 'Buy again', icon: 'want', main: true } as const]),
  ];
}

/**
 * What an action changes. `delete` asks first: a product only in Want leaves your products
 * when you remove it from Want (the product page's "Remove from my products").
 */
export function swipePatch(e: Swipeable, key: SwipeKey, now = new Date()): ItemPatch | 'delete' {
  switch (key) {
    case 'usedUp':
      // As on the product page: into Empties with today's date, off the routine shelf.
      return { ownership_status: 'finished', usage_status: null, finished_at: todayISO(now) };
    case 'want':
    case 'buyAgain':
      return { on_list: true };
    case 'gotIt':
      // From Want or Empties into Have. Coming from Empties keeps the used-up date and count,
      // and the database takes it off the list (bought again). The old one's opening and pack
      // dates go, or the new one would count as open, or even expired.
      if (e.ownershipStatus === 'finished') return { ownership_status: 'owned', ...newOnePatch };
      return e.ownershipStatus === 'wishlist' ? { ownership_status: 'owned' } : { on_list: false };
    case 'removeFromWant':
      return e.ownershipStatus === 'wishlist' ? 'delete' : { on_list: false };
  }
}

/**
 * Undo "Used up", in two saves. First back to Have with its used-up date cleared, so the count
 * goes down again (D71). Then what "Used up" replaced: the date it was used up before, and its
 * place in Want, which the database clears on the way back to Have. Null when there's nothing more.
 */
export function undoUsedUp(before: { usageStatus: UsageStatus | null; finishedAt: string | null; onList: boolean }): {
  first: ItemPatch;
  then: ItemPatch | null;
} {
  const then: ItemPatch = {
    ...(before.finishedAt ? { finished_at: before.finishedAt } : {}),
    ...(before.onList ? { on_list: true } : {}),
  };
  return {
    first: { ownership_status: 'owned', finished_at: null, ...(before.usageStatus ? { usage_status: before.usageStatus } : {}) },
    then: Object.keys(then).length ? then : null,
  };
}

/**
 * "I have another one", straight after Used up: the empty stays counted and dated, and the
 * new one is in Have, not opened yet.
 */
export const anotherOnePatch: ItemPatch = { ownership_status: 'owned', ...newOnePatch };

/** What the message says after each action. */
export const swipeDone: Record<SwipeKey, string> = {
  usedUp: 'Marked as used up',
  want: 'Added to Want',
  buyAgain: 'Added to Want',
  gotIt: 'Moved to Have',
  removeFromWant: 'Taken out of Want',
};
