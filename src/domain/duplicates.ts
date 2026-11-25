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

/** "Dr. Althea" = "dr althea"; "Round Lab" = "Roundlab". */
export function sameBrand(a: string, b: string): boolean {
  const x = compact(a);
  return x !== '' && x === compact(b);
}

/** Same name, or one name is the other with more words ("Moisturising Cream" in "Moisturising Cream 50 ml"). */
export function sameName(a: string, b: string): boolean {
  const x = compact(a);
  const y = compact(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 6 && long.includes(short);
}

export function sameProduct(a: BrandAndName, b: BrandAndName): boolean {
  return sameBrand(a.brand, b.brand) && sameName(a.name, b.name);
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
    !brand && words.length ? words.join(' ') : '',
    brand,
  ];
  return [...new Set(out.filter(Boolean))];
}
