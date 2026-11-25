import { catalogueQueries, findSame, normalize, sameBrand, sameName, sameProduct } from '../duplicates';

describe('same product (D69)', () => {
  test('normalize', () => {
    expect(normalize('  Dr. Althéa  345 ')).toBe('dr althea 345');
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
  test('catalogue queries, most precise first', () => {
    expect(catalogueQueries({ brand: 'Purito Seoul', name: 'Bamboo Panthenol Cream' })).toEqual([
      'purito seoul bamboo panthenol cream',
      'purito seoul bamboo panthenol',
      'purito seoul',
    ]);
    expect(catalogueQueries({ brand: null, name: 'Dokdo Toner' })).toEqual(['dokdo toner']);
    expect(catalogueQueries({ brand: 'Anua', name: null })).toEqual(['anua']);
    expect(catalogueQueries({ brand: null, name: null })).toEqual([]);
  });
});
