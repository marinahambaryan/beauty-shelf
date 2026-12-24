import { canRate, starFill } from '../rating';

const P = 'product-1';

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
