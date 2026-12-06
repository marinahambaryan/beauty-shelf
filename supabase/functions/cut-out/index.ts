// Supabase Edge Function: takes a shop's product photo off its plain background (DECISIONS.md D85).
// POST { image: base64 JPEG, at most 900 px } as a signed-in user → { image: base64 PNG } with a
// transparent background, trimmed to the product; or { reason } when it should stay a Polaroid
// (see _shared/cutout.ts). Nothing is stored here: the app saves the cut-out in the person's
// private folder, next to the photo it came from.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts';
import { cutOut } from '../_shared/cutout.ts';

const MAX_BASE64 = 2_000_000;
const MAX_EDGE = 1000;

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

  let image: unknown;
  try {
    ({ image } = await req.json());
  } catch {
    return json({ error: 'bad_image' }, 400);
  }
  if (typeof image !== 'string' || image.length < 100 || image.length > MAX_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(image)) {
    return json({ error: 'bad_image' }, 400);
  }

  let photo: Image;
  try {
    const decoded = await Image.decode(Uint8Array.from(atob(image), (c) => c.charCodeAt(0)));
    if (!(decoded instanceof Image)) return json({ error: 'bad_image' }, 400);
    photo = decoded;
  } catch {
    return json({ error: 'bad_image' }, 400);
  }
  if (Math.max(photo.width, photo.height) > MAX_EDGE) {
    photo = photo.width >= photo.height ? photo.resize(MAX_EDGE, Image.RESIZE_AUTO) : photo.resize(Image.RESIZE_AUTO, MAX_EDGE);
  }

  try {
    const cut = cutOut(photo.bitmap, photo.width, photo.height);
    if (!cut.ok) {
      console.log(`cut-out: stays a Polaroid (${cut.reason}), ${photo.width}x${photo.height}`);
      return json({ reason: cut.reason }, 200);
    }
    console.log(`cut-out: cut ${photo.width}x${photo.height} -> ${cut.width}x${cut.height}`);
    const out = new Image(cut.width, cut.height);
    out.bitmap.set(cut.rgba);
    const png = await out.encode(1);
    return json({ image: toBase64(png), width: cut.width, height: cut.height }, 200);
  } catch (e) {
    console.error('cut-out', e instanceof Error ? e.message : e);
    return json({ error: 'failed' }, 500);
  }
});

function toBase64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}
