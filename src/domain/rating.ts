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

/**
 * Your own products whose rating follows the stars you shared (each shade and every bottle of it),
 * so "My rating" order matches your review wherever you edited it. Not one you only want.
 */
export const ratingFollows = <T extends { productId: string | null; ownershipStatus: OwnershipStatus; rating: number | null }>(
  entries: readonly T[],
  productId: string,
  rating: number,
): T[] => entries.filter((e) => e.productId === productId && e.ownershipStatus !== 'wishlist' && e.rating !== rating);

/** How the nth of five stars is drawn for a rating or an average, to the nearest half: 4.5 is four and a half. */
export function starFill(value: number, n: number): 'full' | 'half' | 'empty' {
  const halves = Math.round(value * 2);
  return halves >= n * 2 ? 'full' : halves === n * 2 - 1 ? 'half' : 'empty';
}
