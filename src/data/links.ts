import { FunctionsHttpError } from '@supabase/supabase-js';

import { splitBrand } from '@/domain/product-names';
import type { Supabase } from '@/lib/supabase';
import { supabaseCatalog } from './catalog';
import { isFrontPage, tidyBrand, tidyName, type LinkLookup } from '../../supabase/functions/_shared/product-page';

export type { LinkLookup, LinkProduct } from '../../supabase/functions/_shared/product-page';

export type LinkErrorCode = 'bad_link' | 'blocked' | 'unreachable' | 'not_a_page' | 'too_large' | 'too_many_lookups' | 'failed';

/** Why a link couldn't be read, in a form the screen can explain. */
export class LinkLookupError extends Error {
  constructor(readonly code: LinkErrorCode) {
    super(`link_${code}`);
  }
}

const CODES: readonly LinkErrorCode[] = ['bad_link', 'blocked', 'unreachable', 'not_a_page', 'too_large', 'too_many_lookups'];

/** Asks the product-from-link server function to read a shop's product page (DECISIONS.md D34). */
export async function lookupLink(db: Supabase, url: string): Promise<LinkLookup> {
  const { data, error } = await db.functions.invoke<LinkLookup>('product-from-link', { method: 'POST', body: { url } });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await (error.context as Response).json().catch(() => null);
      const code = typeof body?.error === 'string' && (CODES as readonly string[]).includes(body.error) ? body.error : 'failed';
      throw new LinkLookupError(code as LinkErrorCode);
    }
    throw error;
  }
  if (!data?.product) throw new LinkLookupError('failed');
  if (isFrontPage(data.sourceUrl, data.product)) throw new LinkLookupError('unreachable');
  // The reader tidies these too (D120); an older one on the server may not yet.
  let brand = tidyBrand(data.product.brand);
  let name = tidyName(data.product.name, brand, data.product.site);
  if (!brand && name) {
    // The page didn't say the brand, but the name may start with one we know.
    const known = await supabaseCatalog(db).brandsStarting(name.split(/\s+/)[0]!).catch(() => []);
    const split = splitBrand(name, known);
    if (split.brand && split.name) {
      brand = split.brand;
      name = split.name;
    }
  }
  return {
    ...data,
    product: { ...data.product, brand, name },
    missing: data.missing.filter((m) => m !== 'brand' || !brand),
  };
}

/** What to tell the person, and whether adding it by hand is the way forward. */
export function linkErrorMessage(code: LinkErrorCode): string {
  switch (code) {
    case 'bad_link':
      return 'That doesn’t look like a shop link. Copy the address of the product page and try again.';
    case 'blocked':
      return 'That shop doesn’t let apps read its pages. Add the details yourself — it only takes a moment.';
    case 'too_many_lookups':
      return 'You’ve looked up a lot of links in the last hour. Try again later, or type it in.';
    default:
      return 'We couldn’t read that page. Check the link and try again, or type it in.';
  }
}
