import { ownMatches } from '../duplicates';

const e = (brand: string, name: string, productId: string | null = null, category = 'makeup') => ({ brand, name, productId, category, variant: null });
const oil = e('Glow ✨', 'Lip Oil 💋');
const rose = e('Նաիրի', 'Վարդի քսուք', null, 'other');
const known = e('Purito', 'Lip Oil', 'p1');

test('finds your products the catalogue does not have', () => {
  expect(ownMatches([oil, rose, known], 'lip oil', null)).toEqual([oil]);
  expect(ownMatches([oil, rose, known], 'oil glow', null)).toEqual([oil]);
  expect(ownMatches([oil, rose, known], 'վարդի', null)).toEqual([rose]);
});
test('keeps to the chosen category, and needs words', () => {
  expect(ownMatches([oil], 'lip', 'skincare')).toEqual([]);
  expect(ownMatches([oil, rose], '💋', null)).toEqual([]);
  expect(ownMatches([oil, rose], '', 'makeup')).toEqual([]);
});
