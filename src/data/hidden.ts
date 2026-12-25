import type { CollectionSummary } from './collections';

/** The list without the products in `hidden`; the same list when none of them is in it. */
export function withoutProducts<T>(all: T[], idOf: (item: T) => string | null, hidden: ReadonlySet<string>): T[] {
  const gone = (item: T) => {
    const id = idOf(item);
    return id !== null && hidden.has(id);
  };
  return hidden.size && all.some(gone) ? all.filter((item) => !gone(item)) : all;
}

/** Your collections and routine, without those products in them. */
export function collectionsWithout(all: CollectionSummary[], hidden: ReadonlySet<string>): CollectionSummary[] {
  if (!hidden.size) return all;
  return all.map((c) => {
    const items = withoutProducts(c.items, (i) => i.libraryItemId, hidden);
    return items === c.items ? c : { ...c, items, itemCount: items.length };
  });
}
