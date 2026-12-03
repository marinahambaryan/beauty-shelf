// Supabase Edge Function: reads a product's pack from a photo (DECISIONS.md D65).
// POST { image: base64 JPEG } as a signed-in user → { brand, name, variant, category, guess }.
// guess is what the product looks like when its name isn't printed ("Dior" · "Addict Lipstick"),
// from the model's own knowledge of packs; the app asks before using it (D77). When the first
// model reads no name and has no guess, a stronger one looks once more (READ_PACK_FALLBACK_MODEL,
// "off" to turn it off). Both count as one read.
// The photo goes to the Anthropic API to be read and is not stored; 30 reads a day each
// (claim_pack_read). Without ANTHROPIC_API_KEY set it answers 503 not_configured, and the
// app simply doesn't fill anything in.
import { createClient } from 'npm:@supabase/supabase-js@2';

const MODEL = Deno.env.get('READ_PACK_MODEL') ?? 'claude-haiku-5-5';
const FALLBACK_MODEL = Deno.env.get('READ_PACK_FALLBACK_MODEL') ?? 'claude-sonnet-5-5';
const MAX_BASE64 = 2_000_000;
const CATEGORIES = ['makeup', 'skincare', 'fragrance', 'haircare', 'body', 'tools', 'other'] as const;

const PROMPT = `This is a photo of a beauty or personal-care product someone owns.
Answer with JSON only, no other text:
{"brand": string|null, "name": string|null, "variant": string|null, "category": one of ${CATEGORIES.map((c) => `"${c}"`).join(', ')} or null,
 "looks_like": {"brand": string, "name": string, "sure": "high"|"medium"|"low"} or null}
First, what is printed on the pack:
- brand: the brand as printed (e.g. "CeraVe", "The Ordinary").
- name: the product's name without the brand, as printed (e.g. "Moisturising Cream").
- variant: the shade, scent or size if printed (e.g. "50 ml", "Ruby Woo"), else null.
- category: what kind of product it is.
Use null for anything you can't read. Never put a brand or name you can't see in these fields.
Then, separately, looks_like: only when the name is NOT printed, which product this is if you recognise it
from how it looks (the case, cap, logo, colours, shape), e.g. {"brand": "Dior", "name": "Addict Lipstick", "sure": "high"}.
The name is the product line as the brand calls it, without the brand. Say how sure you are. Use null if you don't recognise it.`;

type Category = (typeof CATEGORIES)[number];
type Guess = { brand: string; name: string };
type Read = { brand: string | null; name: string | null; variant: string | null; category: Category | null; guess: Guess | null };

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
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return json({ error: 'not_configured' }, 503);

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: user, error: userError } = await db.auth.getUser();
  if (userError || !user.user) return json({ error: 'unauthorized' }, 401);

  let image: unknown;
  try {
    ({ image } = await req.json());
  } catch {
    return json({ error: 'bad_image' }, 400);
  }
  if (typeof image !== 'string' || image.length < 100 || image.length > MAX_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(image)) {
    return json({ error: 'bad_image' }, 400);
  }

  const { error: limitError } = await db.rpc('claim_pack_read');
  if (limitError) console.error('read-pack: claim_pack_read', limitError.message);
  if (limitError) return json({ error: limitError.message.includes('too_many') ? 'too_many_reads' : 'failed' }, 429);

  try {
    let read = await ask(MODEL, key, image, 14_000);
    // Only a brand, or nothing, and no idea what it is: one more look with the stronger model.
    if (!read.name && !read.guess && FALLBACK_MODEL !== 'off' && FALLBACK_MODEL !== MODEL) {
      const again = await ask(FALLBACK_MODEL, key, image, 12_000).catch(() => null);
      if (again && (again.name || again.guess)) read = { ...again, brand: again.brand ?? read.brand, category: again.category ?? read.category };
    }
    return json(read, 200);
  } catch {
    return json({ error: 'failed' }, 502);
  }
});

async function ask(model: string, key: string, image: string, timeout: number): Promise<Read> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model,
      max_tokens: 400,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
            { type: 'text', text: PROMPT },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) {
    // Shows in the function's logs: a wrong key (401), an unknown model (404), the API's limits (429).
    console.error('read-pack: Claude API', model, res.status, (await res.text()).slice(0, 300));
    throw new Error('claude_api');
  }
  const body = await res.json();
  const text: string = (body?.content ?? []).filter((b: { type: string }) => b.type === 'text').map((b: { text: string }) => b.text).join('');
  return clean(text);
}

/** Keeps only short, plain strings and a known category from whatever the model said. */
function clean(text: string): Read {
  let raw: Record<string, unknown> = {};
  try {
    const m = text.match(/\{[\s\S]*\}/);
    raw = m ? JSON.parse(m[0]) : {};
  } catch {
    raw = {};
  }
  const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : null);
  const category = typeof raw.category === 'string' && (CATEGORIES as readonly string[]).includes(raw.category) ? (raw.category as Category) : null;
  const name = str(raw.name, 200);
  // A guess only matters when no name is printed, and only one the model is fairly sure of.
  const l = raw.looks_like && typeof raw.looks_like === 'object' ? (raw.looks_like as Record<string, unknown>) : null;
  const guessBrand = l && str(l.brand, 120);
  const guessName = l && str(l.name, 200);
  const sure = l?.sure === 'high' || l?.sure === 'medium';
  const guess = !name && sure && guessBrand && guessName ? { brand: guessBrand, name: guessName } : null;
  return { brand: str(raw.brand, 120), name, variant: str(raw.variant, 120), category, guess };
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}
