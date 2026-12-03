// Supabase Edge Function: "Find it online" on New product (DECISIONS.md D81).
// POST { brand, name, shade?, exclude? } as a signed-in user → { photos, shops }. `exclude`: up to
// three words to leave out, so a known bestseller doesn't crowd out the brand's other products (D82).
// Searches the web with the Brave Search API (web + image search); the key is the
// BRAVE_SEARCH_API_KEY secret and never leaves the server. Signed-in callers only, sharing the
// 30-an-hour allowance of product-from-link (claim_link_lookup). Nothing is stored here: the app
// keeps a chosen photo only as the person's own private Polaroid, and shops only as links.
import { createClient } from 'npm:@supabase/supabase-js@2';

const BASE = Deno.env.get('BRAVE_SEARCH_BASE') || 'https://api.search.brave.com/res/v1';
// Social sites, and ingredient and review databases: they show a product but don't sell it.
const NOT_SHOPS = /(^|\.)(instagram|facebook|tiktok|youtube|pinterest|reddit|x|twitter|wikipedia|quora|skinsort|incidecoder|cosdna|skincarisma|makeupalley|beautypedia|influenster|medium|substack|blogspot|wordpress)\.(com|org|net)$/i;
/** Letters and digits only: "Round Lab" → "roundlab". */
const keyOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** A page selling it: its title carries the product's full name (D82); thumb is the page's own picture. */
type Shop = { title: string; url: string; host: string; thumb: string | null };
type Photo = { thumb: string; full: string; page: string; host: string; width: number | null; height: number | null; title: string };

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
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: user, error: userError } = await db.auth.getUser();
  if (userError || !user.user) return json({ error: 'unauthorized' }, 401);

  let body: { brand?: unknown; name?: unknown; shade?: unknown; exclude?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const part = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const brand = part(body.brand, 80);
  const name = part(body.name, 160);
  const shade = part(body.shade, 80);
  if (!brand || !name) return json({ error: 'bad_request' }, 400);

  const key = Deno.env.get('BRAVE_SEARCH_API_KEY');
  if (!key) return json({ error: 'not_configured' }, 503);

  const { error: limitError } = await db.rpc('claim_link_lookup');
  if (limitError) return json({ error: limitError.message.includes('too_many') ? 'too_many_lookups' : 'failed' }, 429);

  const exclude = (Array.isArray(body.exclude) ? body.exclude : [])
    .filter((w): w is string => typeof w === 'string' && /^[a-z0-9]{3,20}$/i.test(w))
    .slice(0, 3)
    .map((w) => `-${w.toLowerCase()}`);
  const query = [brand, name, shade, ...exclude].filter(Boolean).join(' ');
  // Only results that name the brand, in their title or address: a made-up or little-known
  // product otherwise brings photos of anything with a similar name.
  const brandKey = keyOf(brand);
  const aboutIt = (title: string, url: string) => !brandKey || keyOf(title).includes(brandKey) || keyOf(url).includes(brandKey);
  const [photos, shops] = await Promise.allSettled([
    searchPhotos(key, query).then((list) => list.filter((p) => aboutIt(p.title, p.page))),
    searchShops(key, query).then((list) => list.filter((s) => aboutIt(s.title, s.url))),
  ]);
  if (photos.status === 'rejected' && shops.status === 'rejected') return json({ error: 'search_failed' }, 502);
  return json({
    query,
    photos: photos.status === 'fulfilled' ? photos.value : [],
    shops: shops.status === 'fulfilled' ? shops.value : [],
  });
});

async function brave<T>(key: string, path: string, params: Record<string, string>): Promise<T> {
  const response = await fetch(`${BASE}${path}?${new URLSearchParams(params)}`, {
    headers: { accept: 'application/json', 'x-subscription-token': key },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`brave_${response.status}`);
  return (await response.json()) as T;
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

async function searchShops(key: string, query: string): Promise<Shop[]> {
  type Web = { web?: { results?: { title?: string; url?: string; thumbnail?: { src?: string } }[] } };
  const data = await brave<Web>(key, '/web/search', { q: query, count: '20', safesearch: 'strict' });
  const seen = new Set<string>();
  const out: Shop[] = [];
  for (const r of data.web?.results ?? []) {
    if (!r.url?.startsWith('https://') || r.url.length > 2000) continue;
    const h = hostOf(r.url);
    if (!h || NOT_SHOPS.test(h) || seen.has(h)) continue;
    seen.add(h);
    const thumb = r.thumbnail?.src?.startsWith('https://') ? r.thumbnail.src : null;
    out.push({ title: strip(r.title ?? h).slice(0, 140), url: r.url, host: h, thumb });
    if (out.length === 10) break;
  }
  return out;
}

async function searchPhotos(key: string, query: string): Promise<Photo[]> {
  type Images = {
    results?: {
      url?: string;
      title?: string;
      source?: string;
      thumbnail?: { src?: string };
      properties?: { url?: string; width?: number | null; height?: number | null };
    }[];
  };
  const data = await brave<Images>(key, '/images/search', { q: query, count: '50', safesearch: 'strict' });
  const seen = new Set<string>();
  const out: Photo[] = [];
  for (const r of data.results ?? []) {
    const full = r.properties?.url;
    const thumb = r.thumbnail?.src;
    if (!full?.startsWith('https://') || !thumb?.startsWith('https://') || seen.has(full)) continue;
    const height = r.properties?.height ?? null;
    if (height !== null && height < 300) continue;
    seen.add(full);
    const page = r.url?.startsWith('https://') ? r.url : full;
    out.push({ thumb, full, page, host: hostOf(page) || r.source || '', width: r.properties?.width ?? null, height, title: strip(r.title ?? '').slice(0, 140) });
    if (out.length === 24) break;
  }
  return out;
}

const strip = (s: string) =>
  s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}
