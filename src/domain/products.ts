import { sortLibrary, expiresOn, type ProductCategory } from './library';
import { normalize } from './duplicates';
import { arrivedOn, type ProfileItem } from './profile';
import { groupSame, splitHave, type Had } from './my-shelf';
import { onYourList, usedUpCount } from './places';
import type { SwipeAction } from './swipe';

/** What a list of your products needs from each entry. */
export type Kept = Had & ProfileItem & { onList: boolean; timesUsedUp: number; repurchaseIntent: 'yes' | 'unsure' | 'no' | null };

/** One product you have, want or used up, with every one of it counted (D127). */
export type YourProduct<T> = {
  key: string;
  /** The one a tap opens: the one you're using, else a spare, else the one in Want, else the last empty. */
  entry: T;
  open: T[];
  spares: T[];
  wanted: boolean;
  empties: number;
  never: boolean;
  /** The first of them to pass its date, "2027-04-12", and which one that is. */
  expires: { on: string; entry: T } | null;
};

/** Your products, one row each however many you have. Archived ones have their own page. */
export function yourProducts<T extends Kept>(entries: readonly T[], routine: ReadonlySet<string>): YourProduct<T>[] {
  const out: YourProduct<T>[] = [];
  for (const [key, group] of groupSame(entries)) {
    const here = group.filter((e) => !e.archivedAt);
    if (!here.length) continue;
    const spares = splitHave(here, routine).spares.flatMap((g) => g.items);
    const open = here
      .filter((e) => e.ownershipStatus === 'owned' && !spares.includes(e))
      .sort((a, b) => Number(routine.has(b.id)) - Number(routine.has(a.id)) || (b.openedOn ?? '').localeCompare(a.openedOn ?? ''));
    const wanted = here.some(onYourList);
    const entry = open[0] ?? spares[0] ?? here.find((e) => e.ownershipStatus === 'wishlist') ?? [...here].sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''))[0]!;
    const expires = [...open, ...spares]
      .flatMap((e) => {
        const on = expiresOn(e.openedOn, e.lastsMonths, e.packExpiresOn);
        return on ? [{ on, entry: e }] : [];
      })
      .sort((a, b) => a.on.localeCompare(b.on))[0];
    out.push({
      key,
      entry,
      open,
      spares,
      wanted,
      // One you archived later was still used up before.
      empties: group.reduce((n, e) => n + usedUpCount(e), 0),
      never: !wanted && here.some((e) => e.repurchaseIntent === 'no'),
      expires: expires ?? null,
    });
  }
  return out;
}

export const emptiesLabel = (n: number) => `${n} ${n === 1 ? 'empty' : 'empties'}`;
const sparesLabel = (n: number) => `${n} ${n === 1 ? 'spare' : 'spares'}`;

/** What you have of it, in a line: "Open · 1 spare · in Want". Search says "On your shelf" for open, and "Don’t buy again" first. */
export function productLine(p: YourProduct<unknown>, inSearch = false): string {
  const words = [
    p.never && inSearch ? 'Don’t buy again' : null,
    p.open.length ? `${inSearch ? 'On your shelf' : 'Open'}${p.open.length > 1 ? ` ×${p.open.length}` : ''}` : null,
    p.spares.length ? sparesLabel(p.spares.length) : null,
    p.empties ? emptiesLabel(p.empties) : null,
    p.wanted ? 'in Want' : null,
  ].filter((w) => w !== null);
  const line = words.join(' · ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}

export const SHOWS = ['all', 'open', 'spares', 'want', 'empties'] as const;
export type Show = (typeof SHOWS)[number];
export const showLabel: Record<Show, string> = { all: 'All', open: 'Open', spares: 'Spares', want: 'Want', empties: 'Empties' };

export function isShown(p: YourProduct<unknown>, show: Show): boolean {
  switch (show) {
    case 'all':
      return true;
    case 'open':
      return p.open.length > 0;
    case 'spares':
      return p.spares.length > 0;
    case 'want':
      return p.wanted;
    case 'empties':
      return p.empties > 0;
  }
}

export const PRODUCT_SORTS = ['expiring', 'added', 'name', 'brand', 'rating'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];
export const productSortLabel: Record<ProductSort, string> = {
  expiring: 'Expiring soon',
  added: 'Recently added',
  name: 'Name A–Z',
  brand: 'Brand A–Z',
  rating: 'My rating',
};

export function sortProducts<T extends Kept>(products: readonly YourProduct<T>[], sort: ProductSort): YourProduct<T>[] {
  if (sort === 'added') return [...products].sort((a, b) => arrivedOn(b.entry).localeCompare(arrivedOn(a.entry)));
  const byEntry = new Map(products.map((p) => [p.entry.id, p]));
  const sorted = sortLibrary(
    products.map((p) => p.entry),
    sort === 'expiring' ? 'name' : sort,
  ).map((e) => byEntry.get(e.id)!);
  if (sort !== 'expiring') return sorted;
  // What passes its date first, then what's open without one, then the rest by name.
  const rank = (p: YourProduct<T>) => (p.expires ? 0 : p.open.length ? 1 : 2);
  return sorted.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || (a.p.expires?.on ?? '').localeCompare(b.p.expires?.on ?? '') || a.i - b.i).map(({ p }) => p);
}

const SUN = /\bsun ?(cream|screen|block)s?\b/g;
const isSunscreen = (text: string, category: ProductCategory) =>
  /\bsun ?(screen|block)|\bsuncream|\bsun\b.*\bcream/.test(text) || ((category === 'skincare' || category === 'body') && /\bspf ?([3-9]0|45|100)/.test(text));

/** Your products that fit what's typed in Search: every word in the brand, name or shade. */
export function findYours<T extends { entry: { brand: string; name: string; variant: string | null; category: ProductCategory } }>(
  products: readonly T[],
  typed: string,
  category: ProductCategory | null,
): T[] {
  // "Sun cream", "suncream" and "sunblock" are sunscreen, as in the catalogue (is_sunscreen, D129).
  const plain = normalize(typed);
  const words = plain.replace(SUN, ' ').split(' ').filter(Boolean);
  const sun = plain.search(SUN) >= 0;
  if (!words.length && !sun) return [];
  return products.filter(({ entry: e }) => {
    if (category && e.category !== category) return false;
    const text = normalize([e.brand, e.name, e.variant].filter(Boolean).join(' '));
    if (sun && !isSunscreen(text, e.category)) return false;
    // "roundlab" finds Round Lab too.
    const tight = text.replace(/ /g, '');
    return words.every((w) => text.includes(w) || tight.includes(w));
  });
}

/** Swipe a row left in All products (D110, D127): what you'd do next with it. */
export function productActions(p: YourProduct<unknown>): SwipeAction[] {
  const want: SwipeAction[] = p.wanted ? [] : [{ key: 'want', label: 'Want', icon: 'want', main: false }];
  if (p.open.length) return [...want, { key: 'usedUp', label: 'Used up', icon: 'empties', main: true }];
  if (p.spares.length) return [...want, { key: 'openIt', label: 'Open it', icon: 'have', main: true }];
  if (p.wanted) {
    return [
      { key: 'removeFromWant', label: 'Remove', icon: 'minus', main: false },
      { key: 'gotIt', label: 'Got it', icon: 'have', main: true },
    ];
  }
  return [
    { key: 'gotIt', label: 'Got it', icon: 'have', main: false },
    { key: 'want', label: 'Buy again', icon: 'want', main: true },
  ];
}
