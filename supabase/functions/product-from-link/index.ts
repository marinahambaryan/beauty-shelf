// Supabase Edge Function: reads a shop's product page for "Add from a link" (DECISIONS.md D34).
// POST { url } as a signed-in user → LinkLookup (see ../_shared/product-page.ts).
// Safety: signed-in callers only, 30 lookups an hour each (claim_link_lookup), public web
// addresses only — checked again after DNS and on every redirect — a time limit and a size
// limit. The page is read, never stored; the photo address is returned for the app to fetch.
import { createClient } from 'npm:@supabase/supabase-js@2';

import {
  charsetOf,
  fromShopifyJson,
  isFrontPage,
  isPrivateAddress,
  mergeProducts,
  missingOf,
  normaliseLink,
  parseProductPage,
  shopifyJsonUrl,
  type LinkLookup,
  type LinkProduct,
} from '../_shared/product-page.ts';

const TIMEOUT_MS = 8000;
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const USER_AGENT = 'Mozilla/5.0 (compatible; BeautyShelf/1.0; reads one product page when a user pastes its link)';

class LinkError extends Error {
  constructor(readonly code: 'bad_link' | 'unreachable' | 'not_a_page' | 'too_large' | 'blocked') {
    super(code);
  }
}

// The web build calls this from a browser, which asks first (OPTIONS) and needs these headers;
// the phone app doesn't. Signed-in callers send a token, not cookies, so any origin is fine.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const db = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: user, error: userError } = await db.auth.getUser();
  if (userError || !user.user) return json({ error: 'unauthorized' }, 401);

  let body: { url?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_link' }, 400);
  }
  const link = typeof body.url === 'string' && body.url.length <= 2000 ? normaliseLink(body.url) : null;
  if (!link) return json({ error: 'bad_link' }, 400);

  const { error: limitError } = await db.rpc('claim_link_lookup');
  if (limitError) return json({ error: limitError.message.includes('too_many') ? 'too_many_lookups' : 'failed' }, 429);

  try {
    const page = await safeFetch(link, 'text/html,application/xhtml+xml');
    if (!/html|xml/i.test(page.type)) throw new LinkError('not_a_page');
    let product: LinkProduct = parseProductPage(page.text, page.url);

    if (isFrontPage(page.url, product)) throw new LinkError('unreachable');

    // Shopify shops: the product JSON names every variant and its barcode.
    const shopify = shopifyJsonUrl(page.url);
    if (shopify) {
      try {
        const res = await safeFetch(new URL(shopify), 'application/json');
        const fromJson = fromShopifyJson(JSON.parse(res.text), page.url);
        if (fromJson) product = mergeProducts(fromJson, product);
      } catch {
        // Not a Shopify shop after all, or the JSON is switched off: the page is enough.
      }
    }

    const result: LinkLookup = { product, missing: missingOf(product), match: await findInCatalogue(db, product), sourceUrl: page.url };
    return json(result, 200);
  } catch (e) {
    const code = e instanceof LinkError ? e.code : 'unreachable';
    return json({ error: code }, 422);
  }
});

/** Fetches a public web address, following redirects by hand so each hop is checked. */
async function safeFetch(start: URL, accept: string): Promise<{ url: string; type: string; text: string }> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(url);
    let res: Response;
    try {
      res = await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'User-Agent': USER_AGENT, Accept: accept, 'Accept-Language': 'en' },
      });
    } catch {
      throw new LinkError('unreachable');
    }
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get('location');
      await res.body?.cancel();
      const resolved = next ? normaliseLink(new URL(next, url).toString()) : null;
      if (!resolved) throw new LinkError('bad_link');
      url = resolved;
      continue;
    }
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      await res.body?.cancel();
      throw new LinkError('blocked');
    }
    if (!res.ok || !res.body) {
      await res.body?.cancel();
      throw new LinkError('unreachable');
    }
    return { url: url.toString(), type: res.headers.get('content-type') ?? '', text: await readCapped(res.body, res.headers.get('content-type') ?? '') };
  }
  throw new LinkError('unreachable');
}

async function readCapped(body: ReadableStream<Uint8Array>, contentType: string): Promise<string> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new LinkError('too_large');
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  const charset = charsetOf(contentType, new TextDecoder('latin1').decode(all.subarray(0, 4096)));
  try {
    return new TextDecoder(charset).decode(all);
  } catch {
    // A charset nobody knows.
    return new TextDecoder().decode(all);
  }
}

/** Refuses names that resolve to private or local addresses (no peeking inside networks). */
async function assertPublic(url: URL) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isPrivateAddress(host)) throw new LinkError('bad_link');
  if (/^[\d.]+$/.test(host) || host.includes(':')) return;
  const addresses: string[] = [];
  for (const kind of ['A', 'AAAA'] as const) {
    try {
      addresses.push(...(await Deno.resolveDns(host, kind)));
    } catch {
      // No record of this kind.
    }
  }
  if (!addresses.length) throw new LinkError('unreachable');
  if (addresses.some(isPrivateAddress)) throw new LinkError('bad_link');
}

/** The same product in the catalogue: by barcode first, then by brand and name. */
// deno-lint-ignore no-explicit-any
async function findInCatalogue(db: any, p: LinkProduct): Promise<LinkLookup['match']> {
  const shape = (row: { id: string; name: string; image_url: string | null; brands: { name: string } | null }, variantId: string | null) => ({
    productId: row.id,
    variantId,
    brand: row.brands?.name ?? '',
    name: row.name,
    imagePath: row.image_url,
  });
  if (p.barcode) {
    const { data } = await db
      .from('product_variants')
      .select('id, products!inner(id, name, image_url, catalog_status, brands(name))')
      .eq('barcode', p.barcode)
      .eq('products.catalog_status', 'active')
      .limit(1)
      .maybeSingle();
    if (data?.products) return shape(data.products, data.id);
  }
  if (p.brand && p.name) {
    const { data } = await db
      .from('products')
      .select('id, name, image_url, brands!inner(name, normalized_name)')
      .eq('brands.normalized_name', p.brand.trim().toLowerCase())
      .ilike('name', p.name.trim().replace(/[%_\\]/g, (c) => `\\${c}`))
      .eq('catalog_status', 'active')
      .limit(1)
      .maybeSingle();
    if (data) return shape(data, null);
  }
  return null;
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}
