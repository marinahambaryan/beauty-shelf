import { nameFits, normalize, sameName } from './duplicates';

/**
 * Product names (D82). A name is "short" when it only says what kind of product it is
 * ("toner", "hydrating night cream", "lip tint"), not which one: nothing is left once product
 * types, common describing words and sizes are taken out. Short names get the "Which one is
 * it?" sheet with full names found online, and a flag for admins if kept.
 */
const TYPES = [
  'toner', 'serum', 'essence', 'ampoule', 'cream', 'creme', 'moisturizer', 'moisturiser', 'lotion', 'gel', 'balm', 'oil',
  'cleanser', 'cleansing', 'foam', 'wash', 'micellar', 'water', 'mask', 'sheet', 'peel', 'exfoliant', 'exfoliator', 'scrub',
  'sunscreen', 'spf', 'sun', 'mist', 'spray', 'pad', 'pads', 'patch', 'patches', 'eye', 'face', 'facial', 'lip', 'lips',
  'lipstick', 'gloss', 'tint', 'liner', 'mascara', 'brow', 'eyeliner', 'eyeshadow', 'shadow', 'palette', 'foundation',
  'concealer', 'blush', 'bronzer', 'highlighter', 'primer', 'powder', 'setting', 'cushion', 'stick', 'pencil',
  'shampoo', 'conditioner', 'hair', 'scalp', 'treatment', 'body', 'hand', 'foot', 'butter', 'soap', 'deodorant',
  'perfume', 'parfum', 'fragrance', 'cologne', 'eau', 'de', 'toilette', 'nail', 'polish', 'brush', 'sponge',
];
const DESCRIBING = [
  'hydrating', 'moisturizing', 'moisturising', 'nourishing', 'soothing', 'calming', 'brightening', 'gentle', 'daily',
  'night', 'day', 'matte', 'liquid', 'cream', 'light', 'rich', 'deep', 'mild', 'fresh', 'clear', 'pore', 'barrier',
  'repair', 'anti', 'aging', 'ageing', 'facial', 'skin', 'care', 'the', 'a', 'and', 'for', 'with', 'my', 'new', 'mini',
  'travel', 'size', 'set', 'refill', 'original', 'classic', 'super', 'ultra', 'extra', 'intense', 'plus',
  // Shop category pages: "Face Toners, Washes & Makeup Removers | Skin Care | Beauty".
  'makeup', 'beauty', 'skincare', 'remover', 'removers', 'collection', 'category', 'products', 'all', 'shop', 'kit', 'bundle',
];
const COMMON = new Set([...TYPES, ...DESCRIBING]);
const SIZE = /^(\d+([.,]\d+)?(ml|l|g|kg|mg|oz|floz|pcs?|ea)?|ml|l|g|kg|mg|oz|fl|floz|pcs?|ea)$/;

export function isShortName(name: string): boolean {
  const words = normalize(name).split(' ').filter(Boolean);
  if (!words.length) return false;
  return words.every((w) => COMMON.has(w) || COMMON.has(w.replace(/e?s$/, '')) || SIZE.test(w));
}

/** A shop page with a title that names the product (from Find it online). */
export type NamedPage = { title: string; url: string; host: string; thumb: string | null };
/** A photo found online, with the page it's on. */
export type PagePhoto = { full: string; thumb: string; page: string };

/** A full name for what was typed, with the shops that use it and a photo of it. */
export type NameCandidate = {
  name: string;
  /** The brand as the shop pages write it ("Round Lab" for a typed "roundlab"), if they do. */
  brand: string | null;
  shops: { url: string; host: string }[];
  /** The best photo for it: one from the same page, else the page's own picture. */
  photo: string | null;
  photoThumb: string | null;
};

const SEPARATORS = /\s+[|–—:·•]\s+|\s+-\s+|\s*\|\s*/;
const NOISE = [
  /\([^)]*\)|\[[^\]]*\]/g,
  /\b\d+([.,]\d+)?\s?(ml|l|g|kg|mg|oz|fl\.?\s?oz|pcs?|ea|sheets?|pads?)\b/gi,
  /\b(buy|shop|official|online|review|reviews|sale|free shipping|new|best seller|bestseller|authentic|korean skincare|k-beauty)\b/gi,
  /\s[x×]\s?\d+\b/gi,
];

const titleCase = (s: string) =>
  s.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());

/** Takes the brand off either end: "ROUND LAB Birch Juice Toner" → "Birch Juice Toner". */
function withoutBrand(text: string, brand: string): string {
  const key = normalize(brand).replace(/ /g, '');
  if (!key) return text;
  const words = text.split(/\s+/).filter(Boolean);
  const keyOf = (ws: string[]) => normalize(ws.join(' ')).replace(/ /g, '');
  for (let n = Math.min(4, words.length); n > 0; n--) {
    if (keyOf(words.slice(0, n)) === key) return words.slice(n).join(' ');
  }
  for (let n = Math.min(5, words.length); n > 0; n--) {
    const tail = words.slice(-n);
    const by = tail[0]?.toLowerCase() === 'by' ? tail.slice(1) : tail;
    if (keyOf(by) === key) return words.slice(0, -n).join(' ');
  }
  return text;
}

/**
 * What was typed in Search, as brand and name, when it starts with a brand we know: "anua peach
 * serum" → Anua, "peach serum". A brand that's also an everyday word (Essence) is left in the name.
 */
export function splitBrand(typed: string, brands: readonly string[]): { brand: string; name: string } {
  const text = typed.trim();
  let best = { brand: '', name: text };
  for (const brand of brands) {
    if (isShortName(brand)) continue;
    const words = text.split(/\s+/);
    const key = normalize(brand).replace(/ /g, '');
    for (let n = Math.min(5, words.length); key && n > 0; n--) {
      const rest = words.slice(n).join(' ');
      if (normalize(words.slice(0, n).join(' ')).replace(/ /g, '') !== key) continue;
      if (!best.brand || rest.length < best.name.length) best = { brand, name: rest };
      break;
    }
  }
  return best;
}

/**
 * The brand as a shop page's title writes it, if it's there in any spacing or case:
 * "ROUND LAB 1025 Dokdo Toner" with "roundlab" → "Round Lab".
 */
export function brandAsWritten(title: string, brand: string): string | null {
  const key = normalize(brand).replace(/ /g, '');
  if (!key) return null;
  const words = title.split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    for (let n = 1; n <= 4 && i + n <= words.length; n++) {
      const part = words.slice(i, i + n);
      if (normalize(part.join(' ')).replace(/ /g, '') !== key) continue;
      const text = part.join(' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}+&.']+$/gu, '');
      return text === text.toUpperCase() || text === text.toLowerCase() ? titleCase(text) : text;
    }
  }
  return null;
}

/** The product name inside a shop page's title, or null when the title doesn't name one. */
export function nameFromTitle(title: string, brand: string, typed: string): string | null {
  const parts = title.split(SEPARATORS).map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    let name = NOISE.reduce((t, re) => t.replace(re, ' '), withoutBrand(part, brand));
    name = withoutBrand(name.replace(/\s+/g, ' ').trim(), brand).replace(/^[\s,:;-]+|[\s,:;-]+$/g, '');
    if (!name || name.length > 70 || !nameFits(typed, name)) continue;
    const words = name.split(' ');
    if (words.length < 2 || words.length > 8 || isShortName(name)) continue;
    // Shops shout ("BIRCH JUICE TONER") or whisper; anything all one case is set in title case.
    return name === name.toUpperCase() || name === name.toLowerCase() ? titleCase(name) : name;
  }
  return null;
}

/**
 * The full names shop pages use for what was typed ("Round Lab" + "toner"), most shops first.
 * The same product written two ways counts once (sameName).
 */
export function nameCandidates(brand: string, typed: string, pages: readonly NamedPage[], photos: readonly PagePhoto[], max = 4): NameCandidate[] {
  const groups: NameCandidate[] = [];
  for (const page of pages) {
    const name = nameFromTitle(page.title, brand, typed);
    if (!name) continue;
    const photo = photos.find((p) => p.page === page.url) ?? null;
    const written = brandAsWritten(page.title, brand);
    const group = groups.find((g) => sameName(g.name, name));
    if (group) {
      // Mixed case ("Round Lab") beats shouting ("ROUND LAB" → "Round Lab" anyway): first one found.
      group.brand ??= written;
      if (!group.shops.some((s) => s.host === page.host)) group.shops.push({ url: page.url, host: page.host });
      if (!group.photo && (photo || page.thumb)) {
        group.photo = photo?.full ?? page.thumb;
        group.photoThumb = photo?.thumb ?? page.thumb;
      }
      continue;
    }
    groups.push({
      name,
      brand: written,
      shops: [{ url: page.url, host: page.host }],
      photo: photo?.full ?? page.thumb,
      photoThumb: photo?.thumb ?? page.thumb,
    });
  }
  return groups.sort((a, b) => b.shops.length - a.shops.length).slice(0, max);
}

/**
 * The distinctive words of a product already found ("1025 Dokdo Toner" → ["1025", "dokdo"]),
 * left out of the web search so the brand's other products show up (D82).
 */
export function distinctiveWords(name: string, typed: string): string[] {
  const typedWords = new Set(normalize(typed).split(' '));
  return normalize(name)
    .split(' ')
    .filter((w) => w.length >= 3 && !COMMON.has(w) && !typedWords.has(w) && !/^\d+$/.test(w))
    .slice(0, 3);
}

/**
 * What's sent to search for something typed: without punctuation at the end of a word, or on its
 * own. iPhones turn two spaces into a full stop, and "purito. cream" found nothing. Every word sent
 * has to match, so brackets, quotes, a lone "&" or emoji, and the invisible characters that come
 * with a name copied from a web page are left out too.
 */
export function searchWords(typed: string): string {
  // "lip-balm" and "spf50" as two words also find "Lip balm" and "SPF 50"; the joined spelling still matches.
  const seen = typed.replace(/[\u200B\u2060\uFEFF\u00AD]/g, '').replace(/[()[\]{}"“”„«»]/g, ' ');
  const words = (seen.trim() || typed.trim()).replace(/(\p{L})[-‐‑–](?=\p{L})/gu, '$1 ').replace(/\bspf(?=\d)/gi, 'spf ').split(/\s+/);
  const bare = words.map((w) => w.replace(/[.,;:!?…։՝،؛؟。，、]+$/, '')).filter((w) => /[\p{L}\p{N}]/u.test(w));
  return (bare.length ? bare : words).join(' ');
}
