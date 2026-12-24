import type { Href } from 'expo-router';

import type { ProductCategory } from '@/domain/library';

/**
 * New product, filled in with one you know already: a spare, or a shade or size Beauty Shelf
 * doesn't list yet. Saved under the same brand and name, it joins the same catalogue product.
 * `checked`: they said it's another one, so it doesn't ask "It's in Have" again. `another`: nor
 * does Home ("Two of the same"), and a spare starts not opened and off the routine shelf.
 */
export const anotherOne = (p: {
  brand: string | null;
  name: string;
  category: ProductCategory;
  variant?: string | null;
  /** The field to open, for a shade or size that isn't listed. */
  ask?: 'shade' | 'size';
}): Href => ({
  pathname: '/add/manual',
  params: { brand: p.brand ?? '', name: p.name, category: p.category, checked: '1', another: '1', ...(p.variant ? { variant: p.variant } : {}), ...(p.ask ? { ask: p.ask } : {}) },
});
