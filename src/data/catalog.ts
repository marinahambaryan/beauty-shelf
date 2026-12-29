import { searchWords } from '@/domain/product-names';
import type { Supabase } from '@/lib/supabase';
import type { ProductCategory } from '@/domain/library';
import { catalogImageUrl } from './images';

export type CatalogSearchResult = {
  productId: string;
  name: string;
  brand: string;
  category: ProductCategory;
  imageUrl: string | null;
  variantCount: number;
  /** Set when the product has no real shades/sizes — add it directly, no picker. */
  defaultVariantId: string | null;
};

export type CatalogVariant = {
  id: string;
  label: string | null;
  shadeName: string | null;
  sizeLabel: string | null;
  imageUrl: string | null;
  isDefault: boolean;
};

export type CatalogProduct = {
  id: string;
  name: string;
  brand: string;
  category: ProductCategory;
  description: string | null;
  imageUrl: string | null;
  /** Photo credit and where the details came from, for imported products (D43). */
  imageCredit: string | null;
  sourceUrl: string | null;
  /** False while only you see it, until an admin publishes it. */
  isPublic: boolean;
  variants: CatalogVariant[];
};

/**
 * The catalog is behind a provider interface so the seeded Supabase catalog can later be
 * joined or replaced by a licensed external source without touching screens (brief §9).
 */
export interface CatalogProvider {
  search(params: { query: string; category?: ProductCategory; limit?: number; offset?: number }): Promise<CatalogSearchResult[]>;
  getProduct(productId: string): Promise<CatalogProduct | null>;
  /** How many products match, for headings like "SKINCARE · 312" while results load in pages (D74). */
  count(params: { query: string; category?: ProductCategory }): Promise<number>;
  /** The same search with its misspelled words put right, for one that found nothing; null when there's nothing to put right. */
  corrected(query: string): Promise<string | null>;
  /** Brands whose name starts with this word, to tell the brand from the name in what was typed. */
  brandsStarting(word: string): Promise<string[]>;
}

export function supabaseCatalog(db: Supabase): CatalogProvider {
  return {
    async search({ query, category, limit = 30, offset = 0 }) {
      const { data, error } = await db.rpc('search_catalog', {
        p_query: searchWords(query),
        p_category: category,
        p_limit: limit,
        p_offset: offset,
      });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        productId: r.product_id,
        name: r.product_name,
        brand: r.brand_name,
        category: r.category,
        imageUrl: catalogImageUrl(r.image_url),
        variantCount: r.variant_count,
        defaultVariantId: r.variant_count === 1 ? (r.default_variant_id ?? null) : null,
      }));
    },

    async count({ query, category }) {
      const { data, error } = await db.rpc('count_catalog', { p_query: searchWords(query), p_category: category });
      if (error) throw error;
      return data ?? 0;
    },

    async corrected(query) {
      const { data, error } = await db.rpc('correct_search', { p_query: searchWords(query) });
      if (error) throw error;
      return data || null;
    },

    async brandsStarting(word) {
      const { data, error } = await db
        .from('brands')
        .select('name')
        .ilike('name', `${word.replace(/[\\%_]/g, '\\$&')}%`)
        .order('name')
        .limit(50);
      if (error) throw error;
      return data.map((b) => b.name);
    },

    async getProduct(productId) {
      const { data, error } = await db
        .from('products')
        .select(
          'id, name, category, description, image_url, image_credit, source_url, is_public, brands(name), product_variants(id, label, shade_name, size_label, image_url, is_default, sort_order)',
        )
        .eq('id', productId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        id: data.id,
        name: data.name,
        brand: data.brands?.name ?? '',
        category: data.category,
        description: data.description,
        imageUrl: catalogImageUrl(data.image_url),
        imageCredit: data.image_credit,
        sourceUrl: data.source_url,
        isPublic: data.is_public,
        variants: [...data.product_variants]
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((v) => ({
            id: v.id,
            label: v.label,
            shadeName: v.shade_name,
            sizeLabel: v.size_label,
            imageUrl: catalogImageUrl(v.image_url),
            isDefault: v.is_default,
          })),
      };
    },
  };
}

/** A shop that sells a catalogue product, in the order the catalogue team put them (D44). */
export type ShopLink = { id: string; shop: string; url: string; host: string };

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

export async function listShopLinks(db: Supabase, productId: string): Promise<ShopLink[]> {
  const { data, error } = await db
    .from('product_links')
    .select('id, shop, url')
    .eq('product_id', productId)
    .order('sort_order')
    .order('created_at');
  if (error) throw error;
  return (data ?? []).map((l) => ({ id: l.id, shop: l.shop, url: l.url, host: hostOf(l.url) }));
}
