import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import type { Supabase } from '@/lib/supabase';
import { cutOutOnDevice } from '../../modules/subject-cutout';
import { PHOTO_BUCKET } from './photos';

/**
 * Cut-outs (D85): a shop's or a found photo, taken off its plain background so it stands on the
 * glass like a catalogue bottle. It's saved in the person's private folder next to the photo it
 * came from ("….jpg" → "….cut.png"), so it needs no column of its own: the library signs both
 * and shows the cut-out when there is one, unless they chose the Polaroid. Your own camera
 * photos aren't cut out. Anything doubtful (a busy background, a white product on white, a set)
 * comes back with a reason and stays a Polaroid.
 *
 * Since D89 the phone cuts it out itself first (Apple Vision on iOS 17+, ML Kit on Android): free,
 * no upload, and it handles busy and white backgrounds the plain-colour cut-out can't. The
 * `cut-out` function is the fallback (Expo Go, older iPhones, ML Kit's model not downloaded yet).
 * Both trim like the admin console: 2% clear at the sides and top, none below.
 */
export const cutoutPathOf = (photoPath: string): string | null =>
  photoPath.endsWith('.jpg') ? photoPath.replace(/\.jpg$/, '.cut.png') : null;

/** The longest edge sent: plenty for a shelf bottle, and quick to cut. */
const SEND_EDGE = 900;
const CUT_TIMEOUT_MS = 20_000;

/** Why a photo stays a Polaroid: the function's reasons (supabase/functions/_shared/cutout.ts), or 'failed'. */
export type CutReason = 'small' | 'busy' | 'too_little' | 'too_much' | 'pieces' | 'several' | 'wide' | 'failed';
export type CutResult = { ok: true; uri: string; base64: string } | { ok: false; reason: CutReason };

const REASONS: readonly CutReason[] = ['small', 'busy', 'too_little', 'too_much', 'pieces', 'several', 'wide'];

/** One line for "On your shelf" when the photo can't be cut out. */
export function cutReasonMessage(reason: CutReason): string {
  switch (reason) {
    case 'small':
      return 'This photo is too small to cut out, so it stays a Polaroid.';
    case 'busy':
      return 'Its background isn’t plain, so it stays a Polaroid.';
    case 'too_little':
      return 'The product blends into its background, so it stays a Polaroid.';
    case 'several':
      return 'There’s more than one thing in it, so it stays a Polaroid.';
    case 'wide':
      return 'It’s too wide to stand on the shelf, so it stays a Polaroid.';
    case 'too_much':
    case 'pieces':
      return 'We couldn’t find the product’s outline, so it stays a Polaroid.';
    default:
      return 'We couldn’t cut this one out right now, so it stays a Polaroid.';
  }
}

/**
 * Asks the cut-out function for a transparent version of the photo at `uri` (a local file or
 * a web address). Never throws: anything that goes wrong just means no cut-out.
 */
export async function makeCutout(db: Supabase, uri: string): Promise<CutResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<CutResult>((resolve) => {
    timer = setTimeout(() => resolve({ ok: false, reason: 'failed' }), CUT_TIMEOUT_MS);
  });
  try {
    return await Promise.race([cut(db, uri), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function cut(db: Supabase, uri: string): Promise<CutResult> {
  try {
    const first = await ImageManipulator.manipulate(uri).renderAsync();
    const big = Math.max(first.width, first.height) > SEND_EDGE;
    const image = big
      ? await ImageManipulator.manipulate(uri)
          .resize(first.width >= first.height ? { width: SEND_EDGE } : { height: SEND_EDGE })
          .renderAsync()
      : first;
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true });

    const onDevice = await cutOutOnDevice(saved.uri);
    if ('base64' in onDevice) {
      return { ok: true, base64: onDevice.base64, uri: `data:image/png;base64,${onDevice.base64}` };
    }
    // The phone has its own cut-out and said no, or failed: it stays a Polaroid. The plain-colour
    // cut-out on the server is only for where the phone has none (Expo Go, the web, iPhones before
    // iOS 17): it can eat white parts on a white page, and a Polaroid is better than that.
    if (onDevice.reason !== 'unsupported') return { ok: false, reason: onDevice.reason === 'failed' ? 'failed' : onDevice.reason };

    if (!saved.base64) return { ok: false, reason: 'failed' };
    const { data, error } = await db.functions.invoke<{ image?: string; reason?: string }>('cut-out', {
      method: 'POST',
      body: { image: saved.base64 },
    });
    if (error || !data?.image) {
      const reason = REASONS.find((r) => r === data?.reason) ?? 'failed';
      return { ok: false, reason };
    }
    return { ok: true, base64: data.image, uri: `data:image/png;base64,${data.image}` };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

const listeners = new Set<() => void>();
/** Called whenever a cut-out is saved, so the library can show it. Returns an unsubscribe. */
export function onCutoutSaved(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Saves a cut-out already made (on the form, D90) next to its photo. Best effort: false if it didn't save. */
export async function saveCutout(db: Supabase, photoPath: string, base64: string): Promise<boolean> {
  const path = cutoutPathOf(photoPath);
  if (!path) return false;
  const { error } = await db.storage
    .from(PHOTO_BUCKET)
    .upload(path, base64ToBytes(base64), { contentType: 'image/png', upsert: true })
    .catch(() => ({ error: true }));
  return !error;
}

/**
 * Makes and saves the cut-out of a photo just uploaded to `photoPath`, in the background: the
 * product is already added and shows as a Polaroid meanwhile. Best effort.
 */
export function cutOutLater(db: Supabase, photoPath: string, uri: string) {
  const path = cutoutPathOf(photoPath);
  if (!path) return;
  void (async () => {
    const result = await makeCutout(db, uri);
    if (!result.ok) return;
    const { error } = await db.storage
      .from(PHOTO_BUCKET)
      .upload(path, base64ToBytes(result.base64), { contentType: 'image/png', upsert: true });
    if (!error) listeners.forEach((l) => l());
  })().catch(() => undefined);
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = new Uint8Array(128);
for (let i = 0; i < ALPHABET.length; i++) LOOKUP[ALPHABET.charCodeAt(i)] = i;

/** Base64 to bytes without atob, which not every runtime the app runs in has. */
export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = LOOKUP[clean.charCodeAt(i)] ?? 0;
    const b = LOOKUP[clean.charCodeAt(i + 1)] ?? 0;
    const c = LOOKUP[clean.charCodeAt(i + 2)] ?? 0;
    const d = LOOKUP[clean.charCodeAt(i + 3)] ?? 0;
    bytes[o++] = (a << 2) | (b >> 4);
    if (i + 2 < clean.length) bytes[o++] = ((b & 15) << 4) | (c >> 2);
    if (i + 3 < clean.length) bytes[o++] = ((c & 3) << 6) | d;
  }
  return bytes.subarray(0, o);
}
