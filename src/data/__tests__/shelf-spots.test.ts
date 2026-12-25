import type { Supabase } from '@/lib/supabase';
import { putLastOnShelf, SHELF_CAPACITY, shelfSpots, withSpot, type CollectionSummary } from '../collections';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: async () => null, setItem: async () => {}, removeItem: async () => {} }));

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

describe('A new product goes on the shelf Home shows', () => {
  /** Just enough of a server: the shelves it has, and what it was asked to change. */
  const server = (shelves: string[][]) => {
    const made: unknown[] = [];
    const laid: { p_collection_id: string; p_library_item_ids: string[] }[] = [];
    const rows = shelves.map((ids, n) => ({
      id: `s${n}`, type: 'shelf', name: 'My shelf', version: 3,
      collection_items: ids.map((id, i) => ({ id: `row-${id}`, library_item_id: id, note: null, sort_order: i })),
    }));
    const db = {
      from: () => ({
        select: () => ({ order: async () => ({ data: rows, error: null }), eq: () => ({ single: async () => ({ data: { id: 's0', version: 4 }, error: null }) }) }),
        insert: (row: unknown) => {
          made.push(row);
          return { select: () => ({ single: async () => ({ data: { id: 'new', version: 1 }, error: null }) }) };
        },
      }),
      rpc: async (_: string, args: (typeof laid)[number]) => {
        laid.push(args);
        return { error: null };
      },
    } as unknown as Supabase;
    return { db, made, laid };
  };

  it('last, on the one there is, even when the page never saw it', async () => {
    const { db, made, laid } = server([['a', 'b']]);
    await putLastOnShelf(db, 'c', null);
    expect(made).toEqual([]);
    expect(laid).toEqual([expect.objectContaining({ p_collection_id: 's0', p_library_item_ids: ['a', 'b', 'c'] })]);
  });
  it('makes the shelf only when there is none', async () => {
    const { db, made, laid } = server([]);
    await putLastOnShelf(db, 'c', null);
    expect(made).toHaveLength(1);
    expect(laid).toEqual([expect.objectContaining({ p_collection_id: 'new', p_library_item_ids: ['c'] })]);
  });
  it('says no when it is full', async () => {
    const { db, laid } = server([Array.from({ length: SHELF_CAPACITY }, (_, i) => `p${i}`)]);
    await expect(putLastOnShelf(db, 'c', null)).rejects.toThrow('shelf_full');
    expect(laid).toEqual([]);
  });
});
