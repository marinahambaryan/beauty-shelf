import { FunctionsHttpError } from '@supabase/supabase-js';

import { sameName } from '@/domain/duplicates';
import { brandAsWritten, nameCandidates, nameFromTitle, type NameCandidate } from '@/domain/product-names';
import type { CutReason } from '@/data/cutout';
import type { Supabase } from '@/lib/supabase';

/** A product photo found online. Only ever kept as the person's own private Polaroid (D81). */
export type OnlinePhoto = { thumb: string; full: string; page: string; host: string; title: string };
/** A page that sells the product. Kept, if they choose, as a link under Where to buy. */
export type OnlineShop = { title: string; url: string; host: string; thumb: string | null };

export type OnlineFound = { photos: OnlinePhoto[]; shops: OnlineShop[] };
export type OnlineFailure = 'not_configured' | 'too_many_lookups' | 'failed';
export type OnlineResult = { ok: true; found: OnlineFound } | { ok: false; reason: OnlineFailure };

export type OnlineQuery = { brand: string; name: string; shade?: string | null; exclude?: string[] };

/** Looks the product up on the web (the find-online server function, D81). */
export async function findOnline(db: Supabase, q: OnlineQuery): Promise<OnlineResult> {
  try {
    const { data, error } = await db.functions.invoke<Partial<OnlineFound>>('find-online', {
      method: 'POST',
      body: { brand: q.brand, name: q.name, shade: q.shade ?? undefined, exclude: q.exclude?.length ? q.exclude : undefined },
    });
    if (error) {
      const body = error instanceof FunctionsHttpError ? await (error.context as Response).json().catch(() => null) : null;
      const code = body && typeof body.error === 'string' ? body.error : '';
      return { ok: false, reason: code === 'not_configured' || code === 'too_many_lookups' ? code : 'failed' };
    }
    return { ok: true, found: cleanFound(data) };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

const isHttps = (v: unknown): v is string => typeof v === 'string' && v.startsWith('https://') && v.length <= 2000;

/** Keeps only well-formed results: https addresses, a few of each. */
export function cleanFound(data: Partial<OnlineFound> | null | undefined): OnlineFound {
  const photos = (Array.isArray(data?.photos) ? data.photos : [])
    .filter((p) => p && isHttps(p.thumb) && isHttps(p.full))
    .slice(0, 24)
    .map((p) => ({
      thumb: p.thumb,
      full: p.full,
      page: isHttps(p.page) ? p.page : p.full,
      host: typeof p.host === 'string' ? p.host : '',
      title: typeof p.title === 'string' ? p.title : '',
    }));
  const shops = (Array.isArray(data?.shops) ? data.shops : [])
    .filter((s) => s && isHttps(s.url) && typeof s.host === 'string' && s.host)
    .slice(0, 10)
    .map((s) => ({ url: s.url, host: s.host, title: typeof s.title === 'string' && s.title ? s.title : s.host, thumb: isHttps(s.thumb) ? s.thumb : null }));
  return { photos, shops };
}

/**
 * Full names for a short one ("Round Lab" + "toner" → "Birch Juice Moisturizing Toner"…), from
 * the titles of shop pages that sell it (D82). Empty when the search fails: the person can
 * still keep what they typed.
 */
export async function findNames(db: Supabase, q: OnlineQuery): Promise<NameCandidate[]> {
  const result = await findOnline(db, q);
  if (!result.ok) return [];
  // Shop pages first, then the titles of photos (they name more of the brand's products).
  // A photo without a title is named by its page's address (".../products/birch-moisturizing-toner").
  const photoPages = result.found.photos.map((p) => ({ title: p.title || slugTitle(p.page), url: p.page, host: p.host, thumb: p.thumb }));
  return nameCandidates(q.brand, q.name, [...result.found.shops, ...photoPages], result.found.photos);
}

/** The page a chosen photo came from: its title names the product (D112). */
export type PhotoSource = { title: string; page: string; host: string };

/**
 * The name the chosen photo's own page gives the product (D112), as a full-name choice with
 * that page as its shop. Null when its title (or, without one, its address) doesn't name it.
 */
export function nameForPhoto(
  source: PhotoSource,
  photo: { full: string; thumb: string | null },
  brand: string,
  typed: string,
): NameCandidate | null {
  const title = source.title || slugTitle(source.page);
  const name = title ? nameFromTitle(title, brand, typed) : null;
  if (!name) return null;
  return { name, brand: brandAsWritten(title, brand), shops: [{ url: source.page, host: source.host }], photo: photo.full, photoThumb: photo.thumb };
}

/**
 * Full names with the chosen photo's first (D112). If another site uses the same name, they're
 * one choice: its shops are added and the chosen photo stays.
 */
export function chosenFirst(names: readonly NameCandidate[], chosen: NameCandidate | null): NameCandidate[] {
  if (!chosen) return [...names];
  const same = names.find((n) => sameName(n.name, chosen.name));
  const shops = [...chosen.shops, ...(same?.shops ?? []).filter((s) => !chosen.shops.some((c) => c.host === s.host))];
  return [{ ...chosen, brand: chosen.brand ?? same?.brand ?? null, shops }, ...names.filter((n) => n !== same)];
}

/** The product part of a page address as words: ".../products/birch-moisturizing-toner?x" → "birch moisturizing toner". */
export function slugTitle(url: string): string {
  try {
    const parts = new URL(url).pathname.split('/').filter((p) => /[a-z]/i.test(p) && /[-_]/.test(p));
    const best = parts.sort((a, b) => b.length - a.length)[0] ?? '';
    return decodeURIComponent(best).replace(/\.[a-z]+$/i, '').replace(/[-_]+/g, ' ').trim();
  } catch {
    return '';
  }
}

/** A shop's name for Where to buy, from its address: "yesstyle.com" → "Yesstyle". */
export function shopName(host: string): string {
  const parts = host.replace(/^www\./, '').split('.');
  const main = parts.length > 2 && /^(global|shop|store|us|uk|en|m)$/.test(parts[0] ?? '') ? parts[1] : parts[0];
  const word = (main ?? host).replace(/-/g, ' ');
  return (word.charAt(0).toUpperCase() + word.slice(1)).slice(0, 80);
}

export function onlineMessage(reason: OnlineFailure): string {
  switch (reason) {
    case 'not_configured':
      return 'Finding products online isn’t set up yet. Keep your photo for now.';
    case 'too_many_lookups':
      return 'You’ve looked up a lot this hour. Try again later.';
    default:
      return 'We couldn’t search right now. Check your connection and try again.';
  }
}

/** What was chosen on Find it online, handed back to the screen that opened it. */
export type OnlineChoice = {
  /** The chosen photo's address, or null when none was chosen (see `own`). */
  photo: string | null;
  /** They picked "Keep my photo" or "No photo for now". Missing: only shops were kept, the photo stays as it is. */
  own?: 'keep' | 'none';
  /** Its small copy from the search, used if the full photo can't be loaded. */
  photoThumb: string | null;
  shops: { url: string; shop: string }[];
  /** They chose to show it as a Polaroid over its cut-out (D85). */
  polaroid?: boolean;
  /** The page the chosen photo is from (D112). */
  source?: PhotoSource | null;
  /** Its cut-out, if Find it online made one (uri null: it stays a Polaroid). Missing: not made yet (D113). */
  cutout?: { uri: string | null; base64: string | null; reason: CutReason | null };
};

let pending: OnlineChoice | null = null;
export const handOnlineChoice = (choice: OnlineChoice) => {
  pending = choice;
};
/** Read once: the screen that opened Find it online takes it when it's shown again. */
export const takeOnlineChoice = (): OnlineChoice | null => {
  const c = pending;
  pending = null;
  return c;
};
