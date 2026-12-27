import { canRate, ratingFollows, starFill } from '../rating';

const P = 'product-1';

describe('ratingFollows', () => {
  const mine = (id: string, over: object = {}) => ({ id, productId: P as string | null, ownershipStatus: 'owned' as const, rating: 5 as number | null, ...over });
  it('takes every one of the product you have or used up', () => {
    const entries = [mine('open'), mine('empty', { ownershipStatus: 'finished', rating: null })];
    expect(ratingFollows(entries, P, 2).map((e) => e.id)).toEqual(['open', 'empty']);
  });
  it('leaves other products, ones you only want, and ones that match already', () => {
    const entries = [mine('other', { productId: 'x' }), mine('own', { productId: null }), mine('want', { ownershipStatus: 'wishlist' }), mine('same', { rating: 2 })];
    expect(ratingFollows(entries, P, 2)).toEqual([]);
  });
});

describe('canRate', () => {
  it('lets you rate what is in Have or Empties', () => {
    expect(canRate([{ productId: P, ownershipStatus: 'owned' }], P)).toBe(true);
    expect(canRate([{ productId: P, ownershipStatus: 'finished' }], P)).toBe(true);
  });
  it('does not let you rate what is only in Want, or not yours at all', () => {
    expect(canRate([{ productId: P, ownershipStatus: 'wishlist' }], P)).toBe(false);
    expect(canRate([{ productId: 'other', ownershipStatus: 'owned' }], P)).toBe(false);
    expect(canRate([], P)).toBe(false);
  });
  it('counts another shade of the same product', () => {
    expect(
      canRate([{ productId: P, ownershipStatus: 'wishlist' }, { productId: P, ownershipStatus: 'finished' }], P),
    ).toBe(true);
  });
});

describe('starFill', () => {
  const drawn = (v: number) => [1, 2, 3, 4, 5].map((n) => starFill(v, n)[0]).join('');
  it('draws to the nearest half star', () => {
    expect(drawn(4)).toBe('ffffe');
    expect(drawn(4.5)).toBe('ffffh');
    expect(drawn(4.3)).toBe('ffffh');
    expect(drawn(4.2)).toBe('ffffe');
    expect(drawn(4.8)).toBe('fffff');
  });
});
