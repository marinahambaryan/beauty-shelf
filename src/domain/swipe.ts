import type { ItemPatch, UsageStatus } from './library';

/**
 * Swipe a product left in All products (D110): the actions behind it (productActions). Swiping
 * only shows them; nothing happens until one is tapped.
 */
export type SwipeKey = 'usedUp' | 'openIt' | 'want' | 'gotIt' | 'removeFromWant';
export type SwipeAction = {
  key: SwipeKey;
  label: string;
  icon: 'empties' | 'want' | 'have' | 'minus';
  /** The main one is drawn dark, at the far right. */
  main: boolean;
};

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
