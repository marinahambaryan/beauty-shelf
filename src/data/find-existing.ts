import { catalogueQueries, closestFit, findSame, nameFits, sameBrand, sameProduct, type BrandAndName } from '@/domain/duplicates';
import { isShortName } from '@/domain/product-names';
import type { ProductCategory } from '@/domain/library';
import type { Supabase } from '@/lib/supabase';
import { supabaseCatalog, type CatalogSearchResult } from './catalog';
import type { LibraryEntry } from './library';

/** Something you're adding that's already there: in your library, or in the catalogue (D69). */
export type Existing =
  /** `loose`: only a close fit (same brand, the name you typed is part of its name), so asked, not assumed. */
  | { kind: 'library'; entry: LibraryEntry; loose?: boolean }
  | { kind: 'catalogue'; product: CatalogSearchResult; loose?: boolean };

/**
 * Catalogue products for what a photo or form says, trying the most precise search first
 * (see catalogueQueries). Empty when nothing matches or the search fails.
 */
export async function searchCatalogueFor(db: Supabase, q: { brand: string | null; name: string | null }, limit = 6): Promise<CatalogSearchResult[]> {
  const catalog = supabaseCatalog(db);
  try {
    for (const query of catalogueQueries(q)) {
      const results = await catalog.search({ query, limit });
      if (results.length) return results;
    }
  } catch {
    // A failed search just means no suggestion.
  }
  return [];
}

/**
 * A brand's products in one category, for a photo where only the brand could be read (D77):
 * "Dior" and makeup rather than everything Dior. Without a category, just the brand.
 */
export async function searchBrandFor(db: Supabase, brand: string, category: ProductCategory | null, limit = 10): Promise<CatalogSearchResult[]> {
  const catalog = supabaseCatalog(db);
  try {
    const inCategory = category ? await catalog.search({ query: brand, category, limit }) : [];
    return inCategory.length ? inCategory : await catalog.search({ query: brand, limit });
  } catch {
    return [];
  }
}

/**
 * The same product already in your library (open it instead of a copy), else in the
 * catalogue (add that one instead). Forgiving (D81): words in any order, a brand written
 * another way ("roundlab"), and a short name ("toner") all find it; a close fit is asked about.
 * Null when there's no brand and name to go on.
 */
export async function findExisting(db: Supabase, library: readonly LibraryEntry[], q: BrandAndName): Promise<Existing | null> {
  if (!q.brand.trim() || !q.name.trim()) return null;
  const mine = findSame(library, q);
  if (mine) return { kind: 'library', entry: mine };

  // The catalogue, most precise search first; each search's results checked for the same product.
  const catalog = supabaseCatalog(db);
  let close: CatalogSearchResult | null = null;
  let hit: CatalogSearchResult | null = null;
  try {
    for (const query of catalogueQueries(q)) {
      const results = (await catalog.search({ query, limit: 30 })).filter((r) => sameBrand(r.brand, q.brand));
      hit = results.find((r) => sameProduct(r, q)) ?? null;
      if (hit) break;
      close ??= closestFit(results, q);
    }
  } catch {
    // A failed search just means no suggestion.
  }
  if (hit) {
    const owned =
      findSame(
        library.filter((e) => e.productId === hit.productId),
        { brand: hit.brand, name: hit.name },
      ) ?? library.find((e) => e.productId === hit.productId);
    return owned ? { kind: 'library', entry: owned } : { kind: 'catalogue', product: hit };
  }

  // Nothing the same: something close you have, else something close in the catalogue.
  const mineClose = closestFit(library, q);
  if (mineClose) return { kind: 'library', entry: mineClose, loose: true };
  if (close) {
    const owned = library.find((e) => e.productId === close.productId);
    return owned ? { kind: 'library', entry: owned, loose: true } : { kind: 'catalogue', product: close, loose: true };
  }
  return null;
}

/**
 * Everything of that brand whose name holds the words typed, for a short name ("Round Lab" +
 * "toner"): the ones you have first, then the catalogue's, fewest extra words first, and any
 * that were themselves added with a short name last (D82). Never treated as the same product:
 * "toner" only says what kind it is.
 */
export async function findAllFits(db: Supabase, library: readonly LibraryEntry[], q: BrandAndName, max = 5): Promise<Existing[]> {
  const fits = (b: BrandAndName) => sameBrand(b.brand, q.brand) && nameFits(q.name, b.name);
  const words = (n: string) => n.trim().split(/\s+/).length + (isShortName(n) ? 100 : 0);
  const mine = library.filter((e) => !e.archivedAt && fits(e)).sort((a, b) => words(a.name) - words(b.name));
  const seen = new Set(mine.map((e) => e.productId).filter(Boolean));
  const out: Existing[] = [];
  for (const e of mine) {
    if (out.some((x) => x.kind === 'library' && (x.entry.productId ? x.entry.productId === e.productId : x.entry.id === e.id))) continue;
    out.push({ kind: 'library', entry: e, loose: true });
  }
  const catalog = supabaseCatalog(db);
  try {
    for (const query of catalogueQueries(q)) {
      const results = (await catalog.search({ query, limit: 30 })).filter((r) => fits(r) && !seen.has(r.productId));
      results.sort((a, b) => words(a.name) - words(b.name));
      for (const r of results) {
        if (seen.has(r.productId)) continue;
        seen.add(r.productId);
        out.push({ kind: 'catalogue', product: r, loose: true });
      }
      if (results.length) break;
    }
  } catch {
    // A failed search: only what you have.
  }
  return out.slice(0, max);
}
