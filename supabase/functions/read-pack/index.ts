// Supabase Edge Function: reads a product's pack from a photo (DECISIONS.md D65).
// POST { image: base64 JPEG } as a signed-in user → { brand, name, variant, category }.
// The photo goes to the Anthropic API to be read and is not stored; 30 reads a day each
// (claim_pack_read). Without ANTHROPIC_API_KEY set it answers 503 not_configured, and the
// app simply doesn't fill anything in.
import { createClient } from 'npm:@supabase/supabase-js@2';

const MODEL = Deno.env.get('READ_PACK_MODEL') ?? 'claude-haiku-5-5';
const MAX_BASE64 = 2_000_000;
const CATEGORIES = ['makeup', 'skincare', 'fragrance', 'haircare', 'body', 'tools', 'other'] as const;

const PROMPT = `This is a photo of a beauty or personal-care product someone owns.
Read what is printed on the pack and answer with JSON only, no other text:
{"brand": string|null, "name": string|null, "variant": string|null, "category": one of ${CATEGORIES.map((c) => `"${c}"`).join(', ')} or null}
- brand: the brand as printed (e.g. "CeraVe", "The Ordinary").
- name: the product's name without the brand (e.g. "Moisturising Cream").
- variant: the shade, scent or size if printed (e.g. "50 ml", "Ruby Woo"), else null.
- category: what kind of product it is.
Use null for anything you can't read with confidence. Never guess a brand that isn't visible.`;

type Read = { brand: string | null; name: string | null; variant: string | null; category: (typeof CATEGORIES)[number] | null };

Deno.serve(async (req) => {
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
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 300,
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
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      // Shows in the function's logs: a wrong key (401), an unknown model (404), the API's limits (429).
      console.error('read-pack: Claude API', res.status, (await res.text()).slice(0, 300));
      return json({ error: 'failed' }, 502);
    }
    const body = await res.json();
    const text: string = (body?.content ?? []).filter((b: { type: string }) => b.type === 'text').map((b: { text: string }) => b.text).join('');
    return json(clean(text), 200);
  } catch {
    return json({ error: 'failed' }, 502);
  }
});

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
  const category = typeof raw.category === 'string' && (CATEGORIES as readonly string[]).includes(raw.category) ? (raw.category as Read['category']) : null;
  return { brand: str(raw.brand, 120), name: str(raw.name, 200), variant: str(raw.variant, 120), category };
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
