import { isIn, placesSentence, stickersOf, type Placed } from '../places';

const p = (over: Partial<Placed>): Placed => ({ ownershipStatus: 'owned', onList: false, timesUsedUp: 0, ...over });

describe('places (D42)', () => {
  test('have one, on your list, used up twice: three stickers and three tabs', () => {
    const e = p({ onList: true, timesUsedUp: 2 });
    expect(stickersOf(e).map((s) => s.label)).toEqual(['HAVE', 'ON YOUR LIST', 'USED UP ×2']);
    expect((['finished', 'owned', 'wishlist'] as const).filter((t) => isIn(e, t))).toEqual(['finished', 'owned', 'wishlist']);
    expect(placesSentence(e)).toBe('You have it, on your list, used up 2 times');
  });

  test('Want is on your list; a used-up product counts at least once', () => {
    expect(stickersOf(p({ ownershipStatus: 'wishlist' })).map((s) => s.label)).toEqual(['ON YOUR LIST']);
    expect(stickersOf(p({ ownershipStatus: 'finished' })).map((s) => s.label)).toEqual(['USED UP']);
    expect(isIn(p({ ownershipStatus: 'finished' }), 'owned')).toBe(false);
  });

  test('archived: one sticker with its reason, and in no tab', () => {
    const e = p({ archivedAt: '2026-11-16', archiveReason: 'expired', onList: true });
    expect(stickersOf(e)).toEqual([{ kind: 'archived', label: 'ARCHIVED · EXPIRED' }]);
    expect(isIn(e, 'wishlist')).toBe(false);
  });
});
