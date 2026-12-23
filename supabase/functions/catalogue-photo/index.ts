// Supabase Edge Function: puts the photo a product was added with into the catalogue (D87).
// POST { product_id } as the signed-in person who just added it to Beauty Shelf. If the product
// has no catalogue photo yet and their add brought one that may be used (found online or on a
// shop's page, or their own when they said yes), it's copied to catalog-images, taken off its
// background when it can be (_shared/cutout.ts, as for their shelf), and set as the photo.
// A photo that can't be cut out is still used, marked for an admin to look at. When the product
// already has a photo but this add was another shade with none of its own, the photo becomes
// that shade's (D91), so milky GLAZED 02 and 04 each show their own. Answers
// { status: 'added' | 'has_photo' | 'no_photo', cut?: boolean }.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts';
import { cutOut } from '../_shared/cutout.ts';

const MAX_EDGE = 900;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: user, error: userError } = await asUser.auth.getUser();
  if (userError || !user.user) return json({ error: 'unauthorized' }, 401);

  let productId: unknown;
  try {
    ({ product_id: productId } = await req.json());
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  if (typeof productId !== 'string' || !/^[0-9a-f-]{36}$/i.test(productId)) return json({ error: 'bad_request' }, 400);

  const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: product } = await service.from('products').select('id, name, image_url').eq('id', productId).maybeSingle();
  if (!product) return json({ error: 'not_found' }, 404);

  // Only the caller's own add, and only a photo that may go into the catalogue.
  const { data: sub } = await service
    .from('catalog_submissions')
    .select('image_path, photo_from_shop, photo_shared, variant_id')
    .eq('product_id', productId)
    .eq('user_id', user.user.id)
    .not('image_path', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!sub || !(sub.photo_from_shop || sub.photo_shared === true)) return json({ status: 'no_photo' }, 200);

  // The product's photo, or (once it has one) the photo of the shade they added, if that shade
  // has none and the product has other shades.
  let forVariant: string | null = null;
  if (product.image_url) {
    if (!sub.variant_id) return json({ status: 'has_photo' }, 200);
    const { data: shades } = await service.from('product_variants').select('id, image_url').eq('product_id', productId);
    const mine = shades?.find((v) => v.id === sub.variant_id);
    if (!mine || mine.image_url || (shades?.length ?? 0) < 2) return json({ status: 'has_photo' }, 200);
    forVariant = mine.id;
  }

  try {
    // The cut-out the app already made for their shelf (on the phone when it can, D89), saved
    // next to the photo: better than cutting again here, and it's what they saw (D94).
    const ready =
      sub.photo_from_shop && sub.image_path.endsWith('.jpg')
        ? (await service.storage.from('product-photos').download(sub.image_path.replace(/\.jpg$/, '.cut.png'))).data
        : null;
    let photo: Image;
    let cut: ReturnType<typeof cutOut> | null;
    if (ready) {
      photo = (await Image.decode(new Uint8Array(await ready.arrayBuffer()))) as Image;
      // The phone's cut-out can be bigger than a shelf needs: same cap as below (D107).
      if (Math.max(photo.width, photo.height) > MAX_EDGE) {
        photo = photo.width >= photo.height ? photo.resize(MAX_EDGE, Image.RESIZE_AUTO) : photo.resize(Image.RESIZE_AUTO, MAX_EDGE);
      }
      cut = { ok: true, rgba: photo.bitmap, width: photo.width, height: photo.height };
    } else {
      const { data: file, error } = await service.storage.from('product-photos').download(sub.image_path);
      if (error || !file) return json({ status: 'no_photo' }, 200);
      photo = (await Image.decode(new Uint8Array(await file.arrayBuffer()))) as Image;
      if (Math.max(photo.width, photo.height) > MAX_EDGE) {
        photo = photo.width >= photo.height ? photo.resize(MAX_EDGE, Image.RESIZE_AUTO) : photo.resize(Image.RESIZE_AUTO, MAX_EDGE);
      }
      // Shop photos are usually on a plain background; their own camera photos rarely are.
      cut = sub.photo_from_shop ? cutOut(photo.bitmap, photo.width, photo.height) : null;
    }
    let bytes: Uint8Array;
    let type: string;
    if (cut?.ok) {
      const out = new Image(cut.width, cut.height);
      out.bitmap.set(cut.rgba);
      bytes = await out.encode(1);
      type = 'image/png';
    } else {
      bytes = await photo.encodeJPEG(88);
      type = 'image/jpeg';
    }

    const slug = product.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'product';
    const name = `${slug}-${crypto.randomUUID().slice(0, 8)}.${type === 'image/png' ? 'png' : 'jpg'}`;
    const { error: upError } = await service.storage.from('catalog-images').upload(name, bytes, { contentType: type });
    if (upError) throw upError;

    // Only if it still has none: someone else's add, or an admin, may have been first.
    const { data: updated } = forVariant
      ? await service
          .from('product_variants')
          .update({ image_url: `catalog-images/${name}` })
          .eq('id', forVariant)
          .is('image_url', null)
          .select('id')
      : await service
          .from('products')
          .update({ image_url: `catalog-images/${name}`, image_credit: null, image_needs_review: !cut?.ok })
          .eq('id', productId)
          .is('image_url', null)
          .select('id');
    if (!updated?.length) {
      await service.storage.from('catalog-images').remove([name]);
      return json({ status: 'has_photo' }, 200);
    }
    console.log(`catalogue-photo: ${productId}${forVariant ? ` shade ${forVariant}` : ''} ${ready ? 'their cut-out' : cut?.ok ? 'cut out' : `as it is (${cut ? cut.reason : 'own photo'})`}`);
    return json({ status: 'added', cut: Boolean(cut?.ok) }, 200);
  } catch (e) {
    console.error('catalogue-photo', e instanceof Error ? e.message : e);
    return json({ error: 'failed' }, 500);
  }
});

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}
