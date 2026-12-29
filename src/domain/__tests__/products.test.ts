import { findYours, isShown, productActions, productLine, sortProducts, yourProducts, type Kept } from '../products';

const entry = (o: Partial<Kept> = {}): Kept => ({
  id: 'a',
  catalogueVariantId: 'v',
  brand: 'Round Lab',
  name: '1025 Dokdo Toner',
  variant: null,
  category: 'skincare',
  rating: null,
  notes: null,
  position: null,
  ownershipStatus: 'owned',
  usageStatus: null,
  repurchaseIntent: null,
  onList: false,
  timesUsedUp: 0,
  finishedAt: null,
  openedOn: null,
  lastsMonths: null,
  packExpiresOn: null,
  archivedAt: null,
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
  ...o,
});
const none: ReadonlySet<string> = new Set();
const one = (...entries: Kept[]) => yourProducts(entries, none)[0]!;

test('one row a product, saying everything you have of it', () => {
  const all = yourProducts(
    [
      entry({ openedOn: '2026-10-12', timesUsedUp: 2, onList: true }),
      entry({ id: 'b', usageStatus: 'unopened', createdAt: '2026-12-01T00:00:00Z' }),
      entry({ id: 'x', catalogueVariantId: 'w', name: 'Cleanser', archivedAt: '2026-12-01T00:00:00Z' }),
    ],
    none,
  );
  expect(all).toHaveLength(1);
  expect(all[0]!.entry.id).toBe('a');
  expect(productLine(all[0]!)).toBe('Open · 1 spare · 2 empties · in Want');
  expect(productLine(all[0]!, true)).toBe('On your shelf · 1 spare · 2 empties · in Want');
  expect(['open', 'spares', 'want', 'empties'].every((s) => isShown(all[0]!, s as 'open'))).toBe(true);
});

test('Search reminds you of the one you won’t buy again', () => {
  const p = one(entry({ ownershipStatus: 'finished', timesUsedUp: 3, repurchaseIntent: 'no' }));
  expect(productLine(p, true)).toBe('Don’t buy again · 3 empties');
  expect(productLine(p)).toBe('3 empties');
});

test('expiring: the first date of all of them; then what’s open, then the rest', () => {
  const list = yourProducts(
    [
      entry({ id: 'w', catalogueVariantId: '1', name: 'A', ownershipStatus: 'wishlist' }),
      entry({ id: 'o', catalogueVariantId: '2', name: 'B' }),
      entry({ id: 'late', catalogueVariantId: '3', name: 'C', openedOn: '2026-10-01', lastsMonths: 12 }),
      entry({ id: 'using', catalogueVariantId: '4', name: 'D', openedOn: '2026-12-01', lastsMonths: 12 }),
      entry({ id: 'spare', catalogueVariantId: '4', name: 'D', usageStatus: 'unopened', packExpiresOn: '2027-02-28' }),
    ],
    none,
  );
  const sorted = sortProducts(list, 'expiring');
  expect(sorted.map((p) => p.entry.id)).toEqual(['using', 'late', 'o', 'w']);
  expect(sorted[0]!.expires).toMatchObject({ on: '2027-02-28', entry: { id: 'spare' } });
  expect(sortProducts(list, 'name').map((p) => p.entry.name)).toEqual(['A', 'B', 'C', 'D']);
});

test('swipe: the next thing you would do', () => {
  const keys = (e: Kept) => productActions(one(e)).map((a) => a.key);
  expect(keys(entry())).toEqual(['want', 'usedUp']);
  expect(keys(entry({ onList: true }))).toEqual(['usedUp']);
  expect(keys(entry({ usageStatus: 'unopened' }))).toEqual(['want', 'openIt']);
  expect(keys(entry({ ownershipStatus: 'wishlist' }))).toEqual(['removeFromWant', 'gotIt']);
  expect(keys(entry({ ownershipStatus: 'finished', timesUsedUp: 1 }))).toEqual(['gotIt', 'want']);
});

test('finds yours by brand, name or shade, in any alphabet', () => {
  const list = yourProducts([entry(), entry({ id: 'k', catalogueVariantId: null, brand: '', name: 'Վարդի յուղ', category: 'makeup' })], none);
  const ids = (typed: string, category: 'skincare' | null = null) => findYours(list, typed, category).map((p) => p.entry.id);
  expect(ids('toner round')).toEqual(['a']);
  expect(ids('roundlab')).toEqual(['a']);
  expect(ids('վարդի')).toEqual(['k']);
  expect(ids('վարդի', 'skincare')).toEqual([]);
  expect(ids('')).toEqual([]);
  expect(ids('💋')).toEqual([]);
});

test('every way to say sunscreen finds yours', () => {
  const list = yourProducts([
    entry({ id: 's', brand: 'Purito', name: 'Daily Soft Touch Sunscreen', catalogueVariantId: 's' }),
    entry({ id: 'f', brand: 'La Roche-Posay', name: 'Anthelios Fluid SPF50+', catalogueVariantId: 'f' }),
    entry({ id: 'c', brand: 'Weleda', name: 'Sunflower Cream', catalogueVariantId: 'c' }),
    entry({ id: 'm', brand: 'Maybelline', name: 'Foundation SPF 30', category: 'makeup', catalogueVariantId: 'm' }),
  ], new Set());
  const ids = (typed: string) => findYours(list, typed, null).map((p) => p.entry.id).sort();
  for (const typed of ['sun cream', 'Suncream', 'sunscreen', 'sun screen', 'sunblock']) expect(ids(typed)).toEqual(['f', 's']);
  expect(ids('purito sun cream')).toEqual(['s']);
  expect(ids('sun')).toEqual(['c', 's']);
});
