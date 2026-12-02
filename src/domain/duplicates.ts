/**
 * Is it the same product? (D69) Used before adding one yourself or from a photo, so a product
 * already in your library opens instead of a copy, and one already in the catalogue is offered
 * instead, keeping ratings and reviews together. A match is only ever a question ("Is it this
 * one?"), so it leans towards asking.
 */
export type BrandAndName = { brand: string; name: string };

/** Lower case, no accents, punctuation as spaces, single spaces. */
export function normalize(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const compact = (s: string) => normalize(s).replace(/ /g, '');
const wordsOf = (s: string) => normalize(s).split(' ').filter(Boolean);

/**
 * "Dr. Althea" = "dr althea"; "Round Lab" = "Roundlab"; "Purito" = "Purito Seoul" (one is the
 * other's start, 4 letters or more).
 */
export function sameBrand(a: string, b: string): boolean {
  const x = compact(a);
  const y = compact(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 4 && long.startsWith(short);
}

/** A word is in the list as is, or as the start of a longer one ("moistur" in "moisturising"). */
function hasWord(list: readonly string[], w: string): boolean {
  return list.some((x) => x === w || (Math.min(x.length, w.length) >= 4 && (x.startsWith(w) || w.startsWith(x))));
}

/** Every word of `typed` is in `name`, in any order: "toner" fits "1025 Dokdo Toner". */
export function nameFits(typed: string, name: string): boolean {
  const t = wordsOf(typed);
  const n = wordsOf(name);
  return t.length > 0 && n.length > 0 && t.every((w) => hasWord(n, w));
}

/**
 * Same name in any word order ("Dokdo Toner 1025" = "1025 Dokdo Toner"), or one name is the
 * other with more words ("Moisturising Cream" in "Moisturising Cream 50 ml"). A one-word
 * name is too short to count on its own ("Cream"); see closestFit for that.
 */
export function sameName(a: string, b: string): boolean {
  const x = compact(a);
  const y = compact(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (short.length >= 6 && long.includes(short)) return true;
  const A = wordsOf(a);
  const B = wordsOf(b);
  const [few, many] = A.length <= B.length ? [A, B] : [B, A];
  if (!few.every((w) => hasWord(many, w))) return false;
  return few.length === many.length || few.join('').length >= 6;
}

export function sameProduct(a: BrandAndName, b: BrandAndName): boolean {
  return sameBrand(a.brand, b.brand) && sameName(a.name, b.name);
}

/**
 * When nothing is the same product: the same brand's product whose name holds every word you
 * typed ("Round Lab" + "toner" → "1025 Dokdo Toner"), the one with the fewest other words.
 * Only ever asked about ("Is it this one?"), never assumed.
 */
export function closestFit<T extends BrandAndName & { archivedAt?: string | null }>(items: readonly T[], q: BrandAndName): T | null {
  const fits = items
    .filter((i) => sameBrand(i.brand, q.brand) && nameFits(q.name, i.name))
    .sort((x, y) => Number(Boolean(x.archivedAt)) - Number(Boolean(y.archivedAt)) || wordsOf(x.name).length - wordsOf(y.name).length);
  return fits[0] ?? null;
}

/** The first of `items` that is the same product, preferring ones that aren't archived. */
export function findSame<T extends BrandAndName & { archivedAt?: string | null }>(items: readonly T[], q: BrandAndName): T | null {
  const same = items.filter((i) => sameProduct(i, q));
  return same.find((i) => !i.archivedAt) ?? same[0] ?? null;
}

/**
 * What to search the catalogue for, most precise first: brand and name, then brand and the
 * name's first two words, then the name alone, then the brand. The catalogue search needs
 * every word to match, so a name read from a photo with extra words still finds something.
 */
export function catalogueQueries(q: { brand: string | null; name: string | null }): string[] {
  const brand = normalize(q.brand ?? '');
  const words = normalize(q.name ?? '').split(' ').filter(Boolean);
  const out = [
    brand && words.length ? `${brand} ${words.join(' ')}` : '',
    brand && words.length > 2 ? `${brand} ${words.slice(0, 2).join(' ')}` : '',
    // The name alone too: a brand typed another way ("roundlab" for "Round Lab") finds nothing
    // with it, and results are checked against the brand afterwards.
    words.length ? words.join(' ') : '',
    brand,
  ];
  return [...new Set(out.filter(Boolean))];
}
