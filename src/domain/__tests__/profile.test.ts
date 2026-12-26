import { moveId, sortProfile, type ProfileItem } from '../profile';

const item = (over: Partial<ProfileItem>): ProfileItem => ({
  id: 'x',
  name: 'Cloud Cream',
  brand: 'Haro',
  category: 'skincare',
  rating: null,
  notes: null,
  ownershipStatus: 'owned',
  finishedAt: null,
  openedOn: null,
  lastsMonths: null,
  position: null,
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
  ...over,
});

describe('sortProfile', () => {
  test('expiring: opened products by best-before, soonest first, then the rest by name', () => {
    const items = [
      item({ id: 'plain', name: 'Aloe Gel' }),
      item({ id: 'later', openedOn: '2026-10-01', lastsMonths: 12 }),
      item({ id: 'soon', openedOn: '2026-01-01', lastsMonths: 12 }),
      item({ id: 'zeta', name: 'Zeta Toner' }),
    ];
    expect(sortProfile(items, 'expiring').map((i) => i.id)).toEqual(['soon', 'later', 'plain', 'zeta']);
  });

  test('recently added, name and rating', () => {
    const items = [
      item({ id: 'a', name: 'Balm', createdAt: '2026-01-01T00:00:00Z', rating: 3 }),
      item({ id: 'b', name: 'Acid', createdAt: '2026-06-01T00:00:00Z', rating: 5 }),
    ];
    expect(sortProfile(items, 'added').map((i) => i.id)).toEqual(['b', 'a']);

    expect(sortProfile(items, 'name').map((i) => i.id)).toEqual(['b', 'a']);
    expect(sortProfile(items, 'rating').map((i) => i.id)).toEqual(['b', 'a']);
  });

  test('“Recently added” means recently put on that tab (D111)', () => {
    const moved = [
      item({ id: 'old-but-just-moved', createdAt: '2026-01-01T00:00:00Z', movedInAt: '2026-12-24T17:00:00Z' }),
      item({ id: 'newer', createdAt: '2026-12-07T00:00:00Z', movedInAt: '2026-12-07T00:00:00Z' }),
    ];
    expect(sortProfile(moved, 'added', 'owned').map((i) => i.id)).toEqual(['old-but-just-moved', 'newer']);
    // In Want, one you have already counts from when it went on your list.
    const want = [
      item({ id: 'wanted', ownershipStatus: 'wishlist', movedInAt: '2026-12-01T00:00:00Z' }),
      item({ id: 'have-and-want', ownershipStatus: 'owned', onList: true, movedInAt: '2026-11-01T00:00:00Z', listedAt: '2026-12-20T00:00:00Z' }),
    ];
    expect(sortProfile(want, 'added', 'wishlist').map((i) => i.id)).toEqual(['have-and-want', 'wanted']);
    // In Empties, by when it was last used up.
    const empties = [
      item({ id: 'finished-long-ago', ownershipStatus: 'owned', timesUsedUp: 1, finishedAt: '2026-03-01', movedInAt: '2026-12-01T00:00:00Z' }),
      item({ id: 'just-finished', ownershipStatus: 'finished', timesUsedUp: 1, finishedAt: '2026-12-20', movedInAt: '2026-12-20T09:00:00Z' }),
    ];
    expect(sortProfile(empties, 'added', 'finished').map((i) => i.id)).toEqual(['just-finished', 'finished-long-ago']);
  });
});

describe('helpers', () => {
  test('moveId moves one id', () => {
    expect(moveId(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveId(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
  });
});
