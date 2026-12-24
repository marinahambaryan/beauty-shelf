import { SHELF_CAPACITY, shelfSpots, withSpot, type CollectionSummary } from '../collections';

const shelf = (ids: string[], type: CollectionSummary['type'] = 'shelf'): CollectionSummary => ({
  id: `${type}-1`,
  type,
  name: 'My shelf',
  description: null,
  look: 'board',
  itemCount: ids.length,
  version: 3,
  items: ids.map((id) => ({
    id: `row-${id}`, libraryItemId: id, variantId: null, personalProductId: null, note: `note ${id}`, checked: null, quantity: null, product: null,
  })),
});

describe('Undo puts a product back on the shelf', () => {
  it('remembers its place and its note, on shelves only', () => {
    expect(shelfSpots([shelf(['a', 'b', 'c']), shelf(['b'], 'custom')], 'b')).toEqual([{ shelfId: 'shelf-1', index: 1, note: 'note b' }]);
    expect(shelfSpots([shelf(['a'])], 'b')).toEqual([]);
  });
  it('goes back between the same products, or at the end of a shorter shelf', () => {
    const spot = { shelfId: 'shelf-1', index: 1, note: 'am' };
    expect(withSpot(shelf(['a', 'c']), 'b', spot)?.map((p) => [p.libraryItemId, p.note])).toEqual([['a', 'note a'], ['b', 'am'], ['c', 'note c']]);
    expect(withSpot(shelf([]), 'b', spot)?.map((p) => p.libraryItemId)).toEqual(['b']);
  });
  it('leaves a full shelf, or one it is on already, alone', () => {
    const spot = { shelfId: 'shelf-1', index: 0, note: null };
    expect(withSpot(shelf(Array.from({ length: SHELF_CAPACITY }, (_, i) => `p${i}`)), 'b', spot)).toBeNull();
    expect(withSpot(shelf(['b']), 'b', spot)).toBeNull();
  });
});
