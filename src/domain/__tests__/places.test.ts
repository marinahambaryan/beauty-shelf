import { isIn, placesSentence, removeBody, removeOneBody, stickersOf, type Placed } from '../places';

const p = (over: Partial<Placed>): Placed => ({ ownershipStatus: 'owned', onList: false, timesUsedUp: 0, ...over });

describe('places (D42)', () => {
  test('have one, on your list, used up twice: three stickers and three tabs', () => {
    const e = p({ onList: true, timesUsedUp: 2 });
    expect(stickersOf(e).map((s) => s.label)).toEqual(['HAVE', 'WANT', 'USED UP ×2']);
    expect((['finished', 'owned', 'wishlist'] as const).filter((t) => isIn(e, t))).toEqual(['finished', 'owned', 'wishlist']);
    expect(placesSentence(e)).toBe('You have it, in Want, used up 2 times');
  });

  test('Want is on your list; a used-up product counts at least once', () => {
    expect(stickersOf(p({ ownershipStatus: 'wishlist' })).map((s) => s.label)).toEqual(['WANT']);
    expect(stickersOf(p({ ownershipStatus: 'finished' })).map((s) => s.label)).toEqual(['USED UP']);
    expect(isIn(p({ ownershipStatus: 'finished' }), 'owned')).toBe(false);
  });

  test('archived: one sticker with its reason, and in no tab', () => {
    const e = p({ archivedAt: '2026-11-16', archiveReason: 'expired', onList: true });
    expect(stickersOf(e)).toEqual([{ kind: 'archived', label: 'ARCHIVED · EXPIRED' }]);
    expect(isIn(e, 'wishlist')).toBe(false);
  });
});

describe('what removing a product takes with it', () => {
  const e = (over: Partial<Placed>) => ({ ...p(over), notes: null, rating: null });
  test('only in Want: nothing more to lose', () => {
    expect(removeBody(e({ ownershipStatus: 'wishlist' }), false)).toBe('It stays in Beauty Shelf, and a review you shared stays.');
  });
  test('added yourself and not public yet: you could not find it again', () => {
    const own = { ...e({ ownershipStatus: 'wishlist' }), source: 'personal' as const };
    expect(removeBody({ ...own, productIsPublic: false }, false)).toBe('It isn’t in search yet, so to have it back you’d add it again.');
    expect(removeBody({ ...own, productIsPublic: true }, false)).toContain('It stays in Beauty Shelf');
  });
  test('used up before: it leaves Empties too', () => {
    expect(removeBody(e({ ownershipStatus: 'wishlist', timesUsedUp: 2 }), false)).toContain('It leaves Empties too, and its used-up count goes.');
    expect(removeBody({ ...e({ timesUsedUp: 1 }), notes: 'nice' }, true)).toMatch(/^Your notes and rating go too\. It leaves Empties and your routine too, /);
  });
  test('in Have but not in your routine: no word about the routine', () => {
    expect(removeBody(e({}), false)).toBe('It stays in Beauty Shelf, and a review you shared stays.');
    expect(removeBody(e({}), true)).toMatch(/^It leaves your routine too\./);
  });
});

test('removing one of several says the others stay', () => {
  expect(removeOneBody({ notes: null, rating: null }, false)).toBe('The others you have of it stay. This one’s dates go.');
  expect(removeOneBody({ notes: 'x', rating: null }, true)).toBe('The others you have of it stay. This one’s note and dates go. It leaves your routine too.');
});
