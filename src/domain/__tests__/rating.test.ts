import { canRate } from '../rating';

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
