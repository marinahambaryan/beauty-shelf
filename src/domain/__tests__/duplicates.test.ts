import { catalogueQueries, closestFit, entryByProduct, findAllSame, findSame, nameFits, normalize, sameBrand, sameName, sameProduct } from '../duplicates';

describe('same product (D69)', () => {
  test('normalize', () => {
    expect(normalize('  Dr. Althéa  345 ')).toBe('dr althea 345');
  });
  test('normalize keeps other alphabets, and plain letters for accented ones', () => {
    expect(normalize('라운드랩 자작나무 토너')).toBe('라운드랩 자작나무 토너');
    expect(normalize('Նուռ Կրեմ')).toBe('նուռ կրեմ');
    expect(normalize('L’Oréal Crème')).toBe('l oreal creme');
    expect(normalize('Bjørk & Łucja')).toBe('bjork lucja');
  });
  test('two different names in another alphabet are not the same product', () => {
    expect(sameProduct({ brand: '라운드랩', name: '자작나무 토너' }, { brand: '라운드랩', name: '자작나무 토너' })).toBe(true);
    expect(sameProduct({ brand: '라운드랩', name: '자작나무 토너' }, { brand: '라운드랩', name: '독도 클렌저' })).toBe(false);
    expect(sameBrand('L’Oréal', 'Loreal')).toBe(true);
  });
  test('brands match without punctuation or spaces', () => {
    expect(sameBrand('Dr. Althea', 'dr althea')).toBe(true);
    expect(sameBrand('Round Lab', 'Roundlab')).toBe(true);
    expect(sameBrand('CeraVe', 'Cerave ')).toBe(true);
    expect(sameBrand('', '')).toBe(false);
    expect(sameBrand('Anua', 'Purito')).toBe(false);
  });
  test('names match exactly or with extra words', () => {
    expect(sameName('Moisturising Cream', 'moisturising cream 50 ml')).toBe(true);
    expect(sameName('Bamboo Panthenol Cream', 'Bamboo Panthenol Cream')).toBe(true);
    expect(sameName('Cream', 'Moisturising Cream')).toBe(false); // too short to count
    expect(sameName('Toner', 'Cleanser')).toBe(false);
  });
  test('needs the same brand too', () => {
    expect(sameProduct({ brand: 'CeraVe', name: 'Moisturising Cream' }, { brand: 'Vichy', name: 'Moisturising Cream' })).toBe(false);
  });
  test('prefers what is not archived', () => {
    const items = [
      { id: 1, brand: 'CeraVe', name: 'Moisturising Cream', archivedAt: '2026-11-01' },
      { id: 2, brand: 'CeraVe', name: 'Moisturising Cream', archivedAt: null },
      { id: 3, brand: 'Anua', name: 'Heartleaf Toner', archivedAt: null },
    ];
    expect(findSame(items, { brand: 'cerave', name: 'moisturising cream' })?.id).toBe(2);
    expect(findSame(items.slice(0, 1), { brand: 'cerave', name: 'moisturising cream' })?.id).toBe(1);
    expect(findSame(items, { brand: 'Purito', name: 'Cream' })).toBeNull();
  });
  test('two shades of the same product: the one in Have comes first, archived last', () => {
    const p = { brand: 'Rare Beauty', name: 'Soft Pinch Liquid Blush', archivedAt: null };
    const shades = [
      { ...p, id: 'old', ownershipStatus: 'owned' as const, archivedAt: '2026-01-01' },
      { ...p, id: 'want', ownershipStatus: 'wishlist' as const },
      { ...p, id: 'have', ownershipStatus: 'owned' as const },
    ];
    expect(findSame(shades, p)?.id).toBe('have');
    expect(findAllSame(shades, p).map((s) => s.id)).toEqual(['have', 'want', 'old']);
  });
  test('catalogue queries, most precise first', () => {
    expect(catalogueQueries({ brand: 'Purito Seoul', name: 'Bamboo Panthenol Cream' })).toEqual([
      'purito seoul bamboo panthenol cream',
      'purito seoul bamboo panthenol',
      'bamboo panthenol cream',
      'purito seoul',
    ]);
    expect(catalogueQueries({ brand: null, name: 'Dokdo Toner' })).toEqual(['dokdo toner']);
    expect(catalogueQueries({ brand: 'Anua', name: null })).toEqual(['anua']);
    expect(catalogueQueries({ brand: null, name: null })).toEqual([]);
  });
});

test('several shades of one product: Have first, then Want, then Empties, archived last', () => {
  const e = (id: string, ownershipStatus: 'owned' | 'wishlist' | 'finished', archivedAt: string | null = null, productId: string | null = 'blush') => ({ id, productId, ownershipStatus, archivedAt });
  const pick = (...list: ReturnType<typeof e>[]) => entryByProduct(list).get('blush')?.id;
  expect(pick(e('grateful', 'wishlist'), e('hope', 'owned'))).toBe('hope');
  expect(pick(e('empty', 'finished'), e('grateful', 'wishlist'))).toBe('grateful');
  expect(pick(e('old', 'owned', '2026-11-01'), e('empty', 'finished'))).toBe('empty');
  expect(pick(e('old', 'owned', '2026-11-01'))).toBe('old');
  expect(entryByProduct([e('mine', 'owned', null, null)]).size).toBe(0);
});

describe('forgiving matches (D81)', () => {
  test('words in any order', () => {
    expect(sameName('Dokdo Toner 1025', '1025 Dokdo Toner')).toBe(true);
    expect(sameProduct({ brand: 'roundlab', name: 'dokdo toner' }, { brand: 'Round Lab', name: '1025 Dokdo Toner' })).toBe(true);
    expect(sameName('Toner Dokdo', 'Heartleaf Toner')).toBe(false);
  });
  test('a brand written shorter or without spaces', () => {
    expect(sameBrand('Purito', 'Purito Seoul')).toBe(true);
    expect(sameBrand('roundlab', 'Round Lab')).toBe(true);
    expect(sameBrand('Dr', 'Dr. Jart+')).toBe(false);
  });
  test('a short name fits the closest product of that brand', () => {
    const items = [
      { brand: 'Round Lab', name: '1025 Dokdo Cleanser' },
      { brand: 'Round Lab', name: 'Birch Juice Moisturizing Toner' },
      { brand: 'Round Lab', name: '1025 Dokdo Toner' },
      { brand: 'Anua', name: 'Heartleaf Toner' },
    ];
    expect(nameFits('toner', '1025 Dokdo Toner')).toBe(true);
    expect(closestFit(items, { brand: 'roundlab', name: 'toner' })?.name).toBe('1025 Dokdo Toner');
    expect(closestFit(items, { brand: 'Round Lab', name: 'birch' })?.name).toBe('Birch Juice Moisturizing Toner');
    expect(closestFit(items, { brand: 'Round Lab', name: 'serum' })).toBeNull();
    expect(closestFit(items, { brand: 'Purito', name: 'toner' })).toBeNull();
  });
});
