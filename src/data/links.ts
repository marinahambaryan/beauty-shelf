import { FunctionsHttpError } from '@supabase/supabase-js';

import type { Supabase } from '@/lib/supabase';
import type { LinkLookup } from '../../supabase/functions/_shared/product-page';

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
  return data;
}

/** What to tell the person, and whether adding it by hand is the way forward. */
export function linkErrorMessage(code: LinkErrorCode): string {
  switch (code) {
    case 'bad_link':
      return 'That doesn’t look like a shop link. Copy the address of the product page and try again.';
    case 'blocked':
      return 'That shop doesn’t let apps read its pages. Add the details yourself — it only takes a moment.';
    case 'too_many_lookups':
      return 'You’ve looked up a lot of links in the last hour. Try again later, or add it yourself.';
    default:
      return 'We couldn’t read that page. Check the link, or add the details yourself.';
  }
}
