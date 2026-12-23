import type { OwnershipStatus } from './library';

/**
 * Whether you can post a public rating for a catalogue product (D100): you have it in Have
 * or Empties, through any shade or size, archived or not. Want alone isn't enough. Mirrors
 * can_rate_product() in the database, which has the last word.
 */
export function canRate(
  entries: readonly { productId: string | null; ownershipStatus: OwnershipStatus }[],
  productId: string,
): boolean {
  return entries.some((e) => e.productId === productId && e.ownershipStatus !== 'wishlist');
}
