import { personalProductSchema } from '../validation';

const base = { category: 'skincare', status: 'owned', notes: '', shade: '', size: '' };
const read = (brand: string, name: string) => personalProductSchema.safeParse({ ...base, brand, name });

test('a name pasted from a web page loses its invisible characters', () => {
  const r = read('Anua', '\u200BHeartleaf\u00AD  Toner\u200B');
  expect(r.success && r.data.name).toBe('Heartleaf Toner');
});

test('a name of only invisible characters is no name', () => {
  const r = read('Anua', ' \u200B\u200B ');
  expect(r.error?.issues.map((i) => i.message)).toEqual(['Enter the product name.']);
});
