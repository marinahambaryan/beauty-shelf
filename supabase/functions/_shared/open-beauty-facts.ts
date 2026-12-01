// Turns Open Beauty Facts products into Beauty Shelf catalogue rows (DECISIONS.md D43).
// Pure code, so the app's tests can run it.
// Deno needs the extension; the app's TypeScript check doesn't allow it.
// @ts-ignore TS5097
import { guessCategory, tidyName, type Category } from './product-page.ts';

export type ObfProduct = {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  brands?: string;
  quantity?: string;
  categories_tags?: string[];
  image_front_url?: string;
  lang?: string;
  images?: Record<string, { sizes?: { full?: { w?: number; h?: number } } }>;
  unique_scans_n?: number;
};

export type CatalogueRow = {
  code: string;
  brand: string;
  name: string;
  category: Category;
  size: string | null;
  imageUrl: string;
  /** The largest version of the front photo. */
  fullImageUrl: string;
  sourceUrl: string;
  /** Small, wide or low photos are imported but flagged for an admin to replace. */
  needsReview: boolean;
};

export const OBF = 'https://world.openbeautyfacts.org';
export const OBF_FIELDS = 'code,product_name,product_name_en,brands,quantity,categories_tags,image_front_url,lang,images,unique_scans_n';
export const IMAGE_CREDIT = 'Photo: Open Beauty Facts contributors · CC BY-SA';

/** "L’Oréal Paris" → "l-oreal-paris", the way Open Beauty Facts tags brands. */
export const brandTag = (brand: string) =>
  brand
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const tidySize = (q: string | undefined): string | null => {
  const s = q?.trim().replace(/\s+/g, ' ').replace(/(\d)\s*(ml|g|oz|l)\b/gi, (_m, n: string, u: string) => `${n} ${u.toLowerCase()}`);
  return s && s.length <= 40 ? s : null;
};

/** The front photo's largest size, from its 400 px URL (…/front_fr.12.400.jpg → …/front_fr.12.full.jpg). */
export const fullSize = (url: string) => url.replace(/\.(\d+)\.(?:100|200|400)\.jpg$/, '.$1.full.jpg');

function frontSize(p: ObfProduct): { w: number; h: number } | null {
  const keys = Object.keys(p.images ?? {}).filter((k) => /^front(_[a-z]{2})?$/.test(k));
  const key = keys.find((k) => k === `front_${p.lang}`) ?? keys[0];
  const full = key ? p.images?.[key]?.sizes?.full : undefined;
  return full?.w && full?.h ? { w: full.w, h: full.h } : null;
}

/** A product we can use: a name, a brand, a barcode and a front photo. Null otherwise. */
export function toRow(p: ObfProduct): CatalogueRow | null {
  const code = p.code?.trim();
  const brand = p.brands?.split(',')[0]?.trim();
  const rawName = (p.product_name_en || p.product_name || '').trim();
  if (!code || !/^[0-9]{8,14}$/.test(code) || !brand || !rawName || !p.image_front_url) return null;
  const name = (tidyName(rawName, brand, '') ?? rawName).slice(0, 200);
  // "en:face-creams" → "face creams". Open Beauty Facts lists tags general → specific, so the
  // most specific tag is tried first, then the name.
  const tags = (p.categories_tags ?? []).map((t) => t.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ')).reverse();
  const size = frontSize(p);
  return {
    code,
    brand: brand.slice(0, 120),
    name,
    category: guessCategory(...tags, name) ?? 'other',
    size: tidySize(p.quantity),
    imageUrl: p.image_front_url,
    fullImageUrl: fullSize(p.image_front_url),
    sourceUrl: `${OBF}/product/${code}`,
    // Upright product shots are taller than wide; tiny or very wide ones won't stand on a shelf.
    needsReview: !size || size.w < 500 || size.h / size.w < 0.9,
  };
}

/** The best products for a brand: most scanned first, one per name, at most `n`. */
export function pickForBrand(products: ObfProduct[], n: number): CatalogueRow[] {
  const seen = new Set<string>();
  const out: CatalogueRow[] = [];
  for (const p of [...products].sort((a, b) => (b.unique_scans_n ?? 0) - (a.unique_scans_n ?? 0))) {
    const row = toRow(p);
    if (!row || seen.has(row.name.toLowerCase())) continue;
    seen.add(row.name.toLowerCase());
    out.push(row);
    if (out.length >= n) break;
  }
  return out;
}
