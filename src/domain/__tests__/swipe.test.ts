import { anotherOnePatch, swipeActions, swipePatch, undoUsedUp } from '../swipe';
import type { Placed } from '../places';

const at = (o: Partial<Placed> = {}): Placed => ({ ownershipStatus: 'owned', onList: false, timesUsedUp: 0, ...o });
const keys = (e: Placed, tab: 'owned' | 'wishlist' | 'finished') => swipeActions(e, tab).map((a) => a.key);
const now = new Date(2026, 11, 24, 10);

describe('swipe actions (D110)', () => {
  it('Have: Want and Used up, Used up the main one; no Want when it is already on the list', () => {
    expect(keys(at(), 'owned')).toEqual(['want', 'usedUp']);
    expect(swipeActions(at(), 'owned').find((a) => a.main)?.key).toBe('usedUp');
    expect(keys(at({ onList: true }), 'owned')).toEqual(['usedUp']);
  });
  it('Want: Remove and Got it; Got it is left out when you have one already', () => {
    expect(keys(at({ ownershipStatus: 'wishlist' }), 'wishlist')).toEqual(['removeFromWant', 'gotIt']);
    expect(keys(at({ onList: true }), 'wishlist')).toEqual(['removeFromWant']);
  });
  it('Empties: Got it (only while it is in Empties) and Buy again (unless already in Want)', () => {
    expect(keys(at({ ownershipStatus: 'finished', timesUsedUp: 1 }), 'finished')).toEqual(['gotIt', 'buyAgain']);
    expect(keys(at({ timesUsedUp: 2 }), 'finished')).toEqual(['buyAgain']);
    expect(keys(at({ ownershipStatus: 'finished', timesUsedUp: 1, onList: true }), 'finished')).toEqual(['gotIt']);
  });
  it('archived products have none', () => {
    expect(keys(at({ archivedAt: '2026-12-01' }), 'owned')).toEqual([]);
  });
});

describe('what each action changes', () => {
  it('Used up goes to Empties dated today, off the routine', () => {
    expect(swipePatch(at(), 'usedUp', now)).toEqual({ ownership_status: 'finished', usage_status: null, finished_at: '2026-12-24' });
  });
  it('Got it moves to Have; for one you have already it just takes it off the list', () => {
    expect(swipePatch(at({ ownershipStatus: 'wishlist' }), 'gotIt')).toEqual({ ownership_status: 'owned' });
    expect(swipePatch(at({ ownershipStatus: 'finished' }), 'gotIt')).toEqual({ ownership_status: 'owned', opened_on: null, pack_expires_on: null });
    expect(swipePatch(at({ onList: true }), 'gotIt')).toEqual({ on_list: false });
  });
  it('Remove from Want asks to delete a product that is only in Want', () => {
    expect(swipePatch(at({ ownershipStatus: 'wishlist' }), 'removeFromWant')).toBe('delete');
    expect(swipePatch(at({ onList: true }), 'removeFromWant')).toEqual({ on_list: false });
  });
  it('Want and Buy again put it on the list', () => {
    expect(swipePatch(at(), 'want')).toEqual({ on_list: true });
    expect(swipePatch(at({ ownershipStatus: 'finished' }), 'buyAgain')).toEqual({ on_list: true });
  });
  it('another one keeps the used-up date and starts with no opening or pack date', () => {
    expect(anotherOnePatch).toEqual({ ownership_status: 'owned', opened_on: null, pack_expires_on: null });
  });
  it('Undo clears the used-up date first, so the count goes down, then puts back what was there', () => {
    expect(undoUsedUp({ usageStatus: null, finishedAt: null, onList: false })).toEqual({
      first: { ownership_status: 'owned', finished_at: null },
      then: null,
    });
    expect(undoUsedUp({ usageStatus: 'using', finishedAt: '2026-05-01', onList: true })).toEqual({
      first: { ownership_status: 'owned', finished_at: null, usage_status: 'using' },
      then: { finished_at: '2026-05-01', on_list: true },
    });
  });
});
