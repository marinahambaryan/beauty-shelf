import { listLine, moveId, shelfNote, sortProfile, type ProfileItem } from '../profile';

const now = new Date(2026, 10, 11, 12, 0);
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
});

describe('listLine', () => {
  test('warns about best-before within a month', () => {
    expect(listLine(item({ openedOn: '2025-12-02', lastsMonths: 12 }), now)).toEqual({ text: 'Expires in 3 weeks', warn: true });
    expect(listLine(item({ openedOn: '2026-05-01', lastsMonths: 6 }), now)).toEqual({ text: 'Expired 10 days ago', warn: true });
  });
  test('opened, with best-before and a note', () => {
    expect(listLine(item({ openedOn: '2026-11-10', lastsMonths: 6, notes: 'half left\nmore' }), now).text).toBe(
      'Opened 10 Nov · best before May 2027 · “half left”',
    );
    expect(listLine(item({ openedOn: '2025-06-04' }), now).text).toBe('Opened 4 Jun 2025');
  });
  test('not opened, used up and want', () => {
    expect(listLine(item({}), now).text).toBe('Not opened yet');
    expect(listLine(item({ ownershipStatus: 'finished', finishedAt: '2026-11-03' }), now).text).toBe('Used up 3 Nov');
    expect(listLine(item({ ownershipStatus: 'wishlist', notes: 'for summer' }), now).text).toBe('“for summer”');
    // D42: the same product on other tabs says where else it is.
    expect(listLine(item({ ownershipStatus: 'finished', finishedAt: '2026-11-03', timesUsedUp: 2 }), now).text).toBe('Used up 3 Nov · ×2');
    expect(listLine(item({ onList: true, timesUsedUp: 2 }), now, 'wishlist').text).toBe('On your list · you have one now');
    expect(listLine(item({ onList: true, timesUsedUp: 2 }), now, 'finished').text).toBe('Used up 2 times · you have one now');
  });
});

describe('helpers', () => {
  test('shelfNote keeps the first line, short', () => {
    expect(shelfNote('holy grail')).toBe('holy grail');
    expect(shelfNote('a very long note about this cream')).toBe('a very long n…');
    expect(shelfNote('  ')).toBeNull();
  });
  test('moveId moves one id', () => {
    expect(moveId(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveId(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
  });
});
