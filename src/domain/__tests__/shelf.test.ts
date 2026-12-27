import type { ProductCategory } from '@/domain/library';
import { fitNote, packLedges, placeNotes } from '@/domain/shelf';

const of = (category: ProductCategory, n: number) => Array.from({ length: n }, (_, i) => ({ category, i }));
const sizes = (ledges: unknown[][]) => ledges.map((l) => l.length);

describe('packLedges', () => {
  test('fits about six lipsticks, four bottles or three body creams on a ledge', () => {
    expect(sizes(packLedges(of('makeup', 6)))).toEqual([6]);
    expect(sizes(packLedges(of('skincare', 4)))).toEqual([4]);
    expect(sizes(packLedges(of('body', 3)))).toEqual([3]);
  });

  test('18 lipsticks and pencils fill exactly three ledges', () => {
    expect(sizes(packLedges([...of('makeup', 12), ...of('tools', 6)]))).toEqual([6, 6, 6]);
  });

  test('a mixed everyday routine stands on three ledges, in order', () => {
    const items = [...of('skincare', 3), ...of('makeup', 7), ...of('fragrance', 1), ...of('makeup', 4)];
    const ledges = packLedges(items);
    expect(ledges).toHaveLength(3);
    expect(ledges.flat()).toEqual(items);
  });

  test('wide products spill onto another ledge rather than being hidden', () => {
    expect(packLedges(of('body', 18)).flat()).toHaveLength(18);
  });

  test('never leaves one product alone on the last ledge when the one above can spare one', () => {
    expect(sizes(packLedges(of('skincare', 5)))).toEqual([3, 2]);
    expect(sizes(packLedges(of('makeup', 1)))).toEqual([1]);
  });

  test('an empty shelf has no ledges', () => {
    expect(packLedges([])).toEqual([]);
  });
});

describe('notes over a ledge', () => {
  const long = ['every morning before sunscreen, thin lay', 'after cleansing, before moisturiser, pat', 'two pumps on damp skin, morning and nigh'];
  it('writes a short note at full size, on one line', () => expect(fitNote('holy grail', 77)).toMatchObject({ full: true, lines: 1, fontSize: 23 }));
  it('fits a long note in the usual room when the next products have none', () => {
    const { notes, extra } = placeNotes([null, long[0], null, null, long[1], null], 353);
    expect(extra).toBe(0);
    expect(notes.filter(Boolean)).toHaveLength(2);
  });
  it('six long notes side by side never overlap, and the room grows instead of cutting them', () => {
    const { notes, extra } = placeNotes([...long, ...long], 353);
    notes.forEach((n, i) => {
      const next = notes[i + 1];
      if (n && next) expect(n.left + n.width).toBeLessThanOrEqual(next.left + 0.001);
    });
    expect(extra).toBeGreaterThan(0);
    expect(extra).toBeLessThan(50);
  });
  it('writes larger where there is more room', () => expect(fitNote(long[0]!, 140).fontSize).toBeGreaterThan(fitNote(long[0]!, 77).fontSize));
});
