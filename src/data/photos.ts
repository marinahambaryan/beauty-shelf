import type { Supabase } from '@/lib/supabase';

/** Private bucket; objects must live under "<user id>/" (storage policies + row CHECKs). */
export const PHOTO_BUCKET = 'product-photos';
/** Matches the bucket's file_size_limit. */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const SIGNED_URL_SECONDS = 60 * 60;

/** Raised before upload so the message can be specific (see toAppError). */
export class PhotoTooLargeError extends Error {
  constructor() {
    super('photo_too_large');
  }
}

/** "<uid>/<time>-<random>.jpg": unguessable enough for a private, per-user folder. */
export function newPhotoPath(userId: string, now = Date.now(), random = Math.random()): string {
  return `${userId}/${now.toString(36)}-${random.toString(36).slice(2, 10)}.jpg`;
}

/** A signed link is reused while it has this long left (D106); after that the path is signed again. */
const REUSE_MS = 15 * 60_000;
const signed = new Map<string, { url: string; until: number }>();

/**
 * Signed links for own photos. One still good for a while is reused, so a library refresh
 * doesn't hand the screens new links for the same photos (D106); only the rest are signed,
 * in one request. A path with no file (a cut-out not made yet) gets no link and isn't kept.
 * `bucket` is the Journal's for its photos (D130).
 */
export async function signPhotos(db: Supabase, paths: string[], now = Date.now(), bucket: string = PHOTO_BUCKET): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  const missing: string[] = [];
  for (const p of paths) {
    const hit = signed.get(`${bucket}/${p}`);
    if (hit && hit.until - now > REUSE_MS) urls.set(p, hit.url);
    else missing.push(p);
  }
  if (!missing.length) return urls;
  const { data, error } = await db.storage.from(bucket).createSignedUrls(missing, SIGNED_URL_SECONDS);
  if (error) throw error;
  for (const row of data ?? []) {
    if (!row.path || !row.signedUrl) continue;
    urls.set(row.path, row.signedUrl);
    signed.set(`${bucket}/${row.path}`, { url: row.signedUrl, until: now + SIGNED_URL_SECONDS * 1000 });
  }
  return urls;
}

/** Forgets the reused links, on sign-out. */
export const forgetSignedPhotos = () => signed.clear();

/**
 * Uploads a prepared JPEG (see preparePhoto) and returns its storage path.
 * Reading the file through fetch works for native file:// URIs and web blob: URIs alike.
 */
export async function uploadPhoto(db: Supabase, userId: string, uri: string, bucket: string = PHOTO_BUCKET, path = newPhotoPath(userId)): Promise<string> {
  const body = await fetch(uri).then((r) => r.arrayBuffer());
  if (body.byteLength > MAX_PHOTO_BYTES) throw new PhotoTooLargeError();
  const { error } = await db.storage.from(bucket).upload(path, body, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}

/**
 * Best effort: a photo left behind only costs storage in the person's own folder, and
 * account deletion removes the whole folder, so a failed clean-up never blocks the user.
 */
export async function removePhotos(db: Supabase, paths: (string | null | undefined)[]) {
  // A photo's cut-out (D85, data/cutout.ts) goes with it; removing one that isn't there is fine.
  const list = paths.filter((p): p is string => Boolean(p)).flatMap((p) => (p.endsWith('.jpg') ? [p, p.replace(/\.jpg$/, '.cut.png')] : [p]));
  if (!list.length) return;
  await db.storage.from(PHOTO_BUCKET).remove(list).catch(() => undefined);
}
