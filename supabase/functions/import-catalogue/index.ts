// Supabase Edge Function: imports catalogue products from Open Beauty Facts (DECISIONS.md D43).
// POST { brands?: string[], perBrand?: number, codes?: string[], dryRun?: boolean }.
// Who may call it: an admin (their sign-in), or a short-lived key from import_tokens in the
// x-import-token header. It writes with the service role: brands, products, a default
// variant with the size and barcode, and a copy of the front photo in catalog-images,
// with the source link and photo credit the licence asks for. Products already in the
// catalogue (same barcode) are skipped. Open Beauty Facts asks for at most ~10 searches a
// minute, so brands are fetched one at a time with a pause.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { brandTag, IMAGE_CREDIT, OBF, OBF_FIELDS, pickForBrand, toRow, type CatalogueRow, type ObfProduct } from '../_shared/open-beauty-facts.ts';

const UA = 'BeautyShelf/1.0 (catalogue import; https://github.com/marinahambaryan/beauty-shelf)';
const MAX_IMAGE = 2 * 1024 * 1024;
const PAUSE_MS = 6500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  // A short-lived key from import_tokens (stored hashed), or an admin's own sign-in.
  let allowed = await validKey(service, req.headers.get('x-import-token'));
  if (!allowed && req.headers.get('Authorization')) {
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization')! } },
      auth: { persistSession: false },
    });
    const { data } = await asUser.rpc('is_admin');
    allowed = data === true;
  }
  if (!allowed) return json({ error: 'forbidden' }, 403);

  let body: { brands?: unknown; perBrand?: unknown; codes?: unknown; dryRun?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const brands = Array.isArray(body.brands) ? body.brands.filter((b): b is string => typeof b === 'string').slice(0, 12) : [];
  const codes = Array.isArray(body.codes) ? body.codes.filter((c): c is string => typeof c === 'string' && /^[0-9]{8,14}$/.test(c)).slice(0, 40) : [];
  const perBrand = typeof body.perBrand === 'number' ? Math.min(Math.max(Math.round(body.perBrand), 1), 6) : 2;
  const dryRun = body.dryRun === true;

  const rows: CatalogueRow[] = [];
  const report: Record<string, unknown>[] = [];
  for (const [i, brand] of brands.entries()) {
    if (i > 0) await sleep(PAUSE_MS);
    const found = await obf<{ products?: ObfProduct[] }>(
      `${OBF}/api/v2/search?brands_tags=${encodeURIComponent(brandTag(brand))}&fields=${OBF_FIELDS}&sort_by=unique_scans_n&page_size=30`,
    );
    const picked = pickForBrand(found?.products ?? [], perBrand);
    report.push({ brand, found: found?.products?.length ?? 0, picked: picked.map((r) => r.name) });
    rows.push(...picked);
  }
  for (const code of codes) {
    const found = await obf<{ product?: ObfProduct }>(`${OBF}/api/v2/product/${code}?fields=${OBF_FIELDS}`);
    const row = found?.product ? toRow(found.product) : null;
    report.push({ code, picked: row ? [row.name] : [] });
    if (row) rows.push(row);
  }
  if (dryRun) return json({ dryRun, rows, report }, 200);

  const imported: string[] = [];
  const skipped: string[] = [];
  for (const row of rows) {
    try {
      const { data: existing } = await service.from('product_variants').select('id').eq('barcode', row.code).limit(1);
      if (existing?.length) {
        skipped.push(`${row.brand} ${row.name}: already in the catalogue`);
        continue;
      }
      const image = await copyPhoto(service, row);
      const brandId = await brandIdFor(service, row.brand);
      const { data: product, error } = await service
        .from('products')
        .insert({
          brand_id: brandId,
          name: row.name,
          category: row.category,
          image_url: image,
          source_url: row.sourceUrl,
          image_credit: image ? IMAGE_CREDIT : null,
          image_needs_review: !image || row.needsReview,
        })
        .select('id')
        .single();
      if (error) throw error;
      const { error: vError } = await service.from('product_variants').insert({
        product_id: product.id,
        label: row.size,
        size_label: row.size,
        barcode: row.code,
        is_default: true,
      });
      if (vError) throw vError;
      imported.push(`${row.brand} ${row.name}${row.needsReview ? ' (photo to check)' : ''}`);
    } catch (e) {
      skipped.push(`${row.brand} ${row.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return json({ imported, skipped, report }, 200);
});

// deno-lint-ignore no-explicit-any
async function validKey(service: any, key: string | null): Promise<boolean> {
  if (!key || key.length < 20) return false;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const { data } = await service.from('import_tokens').select('token_hash').eq('token_hash', hash).gt('expires_at', new Date().toISOString()).maybeSingle();
  return Boolean(data);
}

async function obf<T>(address: string): Promise<T | null> {
  try {
    const res = await fetch(address, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Copies the front photo (full size if under 2 MB, else the 400 px one) into catalog-images. */
// deno-lint-ignore no-explicit-any
async function copyPhoto(service: any, row: CatalogueRow): Promise<string | null> {
  for (const address of [row.fullImageUrl, row.imageUrl]) {
    try {
      const res = await fetch(address, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
      if (!res.ok) continue;
      const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim();
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength > MAX_IMAGE) continue;
      const file = `obf-${row.code}.${type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg'}`;
      const { error } = await service.storage.from('catalog-images').upload(file, bytes, { contentType: type, upsert: true });
      if (error) continue;
      return `catalog-images/${file}`;
    } catch {
      // Try the smaller one.
    }
  }
  return null;
}

// deno-lint-ignore no-explicit-any
async function brandIdFor(service: any, name: string): Promise<string> {
  const { data } = await service.from('brands').select('id').eq('normalized_name', name.trim().toLowerCase()).maybeSingle();
  if (data?.id) return data.id;
  const { data: made, error } = await service.from('brands').insert({ name: name.trim() }).select('id').single();
  if (error) throw error;
  return made.id;
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
