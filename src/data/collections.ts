import type { ProductCategory } from '@/domain/library';
import type { Supabase } from '@/lib/supabase';
import { pickShelf } from '@/lib/current-shelf';
import type { Database } from './database.types';
import { catalogImageUrl } from './images';

export type CollectionType = Database['public']['Enums']['collection_type'];
export type CollectionLook = Database['public']['Enums']['collection_look'];

/** A product as the collection itself knows it, for items that aren't (or aren't yet) in the library. */
export type CollectionProduct = {
  name: string;
  brand: string;
  variant: string | null;
  category: ProductCategory;
  imageUrl: string | null;
};

/** One thing in a collection: a library entry (shelf, custom) or a product to buy (shopping list). */
export type CollectionRef = {
  /** The collection_items row. */
  id: string;
  libraryItemId: string | null;
  variantId: string | null;
  personalProductId: string | null;
  /** Handwriting on the glass above a product on the shelf. */
  note: string | null;
  /** Shopping list only: ticked off, and how many to buy. */
  checked: boolean | null;
  quantity: number | null;
  product: CollectionProduct | null;
};

export type CollectionSummary = {
  id: string;
  type: CollectionType;
  name: string;
  description: string | null;
  look: CollectionLook;
  itemCount: number;
  /** In the collection's own order. */
  items: CollectionRef[];
  version: number;
};

const typeOrder: Record<CollectionType, number> = { shelf: 0, custom: 1, shopping: 2 };

const ITEM_SELECT = `id, library_item_id, catalog_variant_id, personal_product_id, note, sort_order, checked, desired_quantity,
  product_variants(label, image_url, products(name, category, image_url, brands(name))),
  personal_products(name, brand_name, category, variant_label)`;

export async function listCollections(db: Supabase): Promise<CollectionSummary[]> {
  const { data, error } = await db
    .from('collections')
    .select(`id, type, name, description, look, version, created_at, collection_items(${ITEM_SELECT})`)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? [])
    .map((c) => {
      const items: CollectionRef[] = [...(c.collection_items ?? [])]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((i) => {
          const v = i.product_variants;
          const p = i.personal_products;
          const product: CollectionProduct | null = v?.products
            ? {
                name: v.products.name,
                brand: v.products.brands?.name ?? '',
                variant: v.label,
                category: v.products.category,
                imageUrl: catalogImageUrl(v.image_url ?? v.products.image_url),
              }
            : p
              ? { name: p.name, brand: p.brand_name ?? '', variant: p.variant_label, category: p.category, imageUrl: null }
              : null;
          return {
            id: i.id,
            libraryItemId: i.library_item_id,
            variantId: i.catalog_variant_id,
            personalProductId: i.personal_product_id,
            note: i.note,
            checked: i.checked,
            quantity: i.desired_quantity,
            product,
          };
        });
      return {
        id: c.id,
        type: c.type,
        name: c.name,
        description: c.description,
        look: c.look,
        version: c.version,
        items,
        itemCount: items.length,
      };
    })
    .sort((a, b) => typeOrder[a.type] - typeOrder[b.type]);
}

/** Rename or restyle, checked against the version on screen. No row back: changed elsewhere (or gone). */
export async function updateCollection(
  db: Supabase,
  input: { id: string; version: number; patch: { name?: string; look?: CollectionLook } },
) {
  const { data, error } = await db
    .from('collections')
    .update(input.patch)
    .eq('id', input.id)
    .eq('version', input.version)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw await missingOrStale(db, input.id);
}

async function missingOrStale(db: Supabase, id: string) {
  const { data } = await db.from('collections').select('id').eq('id', id).maybeSingle();
  return data ? { message: 'version_conflict' } : { message: 'not found', code: 'P0002' };
}

// ---------------------------------------------------------------------------
// The curated shelf
// ---------------------------------------------------------------------------
export type ShelfPlacement = { libraryItemId: string; note: string | null };

/** A shelf holds up to 18 products (`shelf_capacity()` in the database). */
export const SHELF_CAPACITY = 18;

/** Where a product stands on one of your shelves, with its note on the glass. */
export type ShelfSpot = { shelfId: string; index: number; note: string | null };

export const shelfSpots = (collections: readonly CollectionSummary[], libraryItemId: string): ShelfSpot[] =>
  collections.flatMap((c) => {
    const index = c.type === 'shelf' ? c.items.findIndex((i) => i.libraryItemId === libraryItemId) : -1;
    return index < 0 ? [] : [{ shelfId: c.id, index, note: c.items[index]!.note }];
  });

/** The shelf's products with this one back in its old place; null when it's full or there already. */
export function withSpot(shelf: CollectionSummary, libraryItemId: string, spot: ShelfSpot): ShelfPlacement[] | null {
  const now = shelf.items.flatMap((i): ShelfPlacement[] => (i.libraryItemId ? [{ libraryItemId: i.libraryItemId, note: i.note }] : []));
  if (now.length >= SHELF_CAPACITY || now.some((p) => p.libraryItemId === libraryItemId)) return null;
  return [...now.slice(0, spot.index), { libraryItemId, note: spot.note }, ...now.slice(spot.index)];
}

/**
 * Undo for a product that left Have: the database took it off your shelves, and its note on the
 * glass with it. False when a shelf had no room, or is gone.
 */
export async function putBackOnShelves(db: Supabase, libraryItemId: string, spots: readonly ShelfSpot[]): Promise<boolean> {
  if (!spots.length) return true;
  // Read now: taking it off moved each shelf's version on.
  const collections = await listCollections(db);
  let all = true;
  for (const spot of spots) {
    const shelf = collections.find((c) => c.id === spot.shelfId);
    if (shelf?.items.some((i) => i.libraryItemId === libraryItemId)) continue;
    const placements = shelf ? withSpot(shelf, libraryItemId, spot) : null;
    if (shelf && placements) await saveShelfLayout(db, shelf, placements, shelf.name);
    else all = false;
  }
  return all;
}

/**
 * A new product onto the shelf Home shows, last in line. The shelf is read here, not taken from the
 * page: one that hadn't loaded there would be made a second time, where Home never shows it.
 */
export async function putLastOnShelf(db: Supabase, libraryItemId: string, shownId: string | null): Promise<void> {
  const shelf = pickShelf((await listCollections(db)).filter((c) => c.type === 'shelf'), shownId);
  if (shelf?.items.some((i) => i.libraryItemId === libraryItemId)) return;
  const placements = shelf ? withSpot(shelf, libraryItemId, { shelfId: shelf.id, index: shelf.items.length, note: null }) : [{ libraryItemId, note: null }];
  if (!placements) throw new Error('shelf_full');
  await saveShelfLayout(db, shelf, placements, shelf?.name);
}

/** Saves every shelf this product stands on, changed by `change`. Read here, so its version is the latest. */
async function changeShelvesWith(db: Supabase, libraryItemId: string, change: (now: ShelfPlacement[]) => ShelfPlacement[]) {
  const shelves = (await listCollections(db)).filter((c) => c.type === 'shelf' && c.items.some((i) => i.libraryItemId === libraryItemId));
  for (const shelf of shelves) {
    const now = shelf.items.flatMap((i): ShelfPlacement[] => (i.libraryItemId ? [{ libraryItemId: i.libraryItemId, note: i.note }] : []));
    await saveShelfLayout(db, shelf, change(now), shelf.name);
  }
}

/** Takes a product off your shelf; it stays in Have. */
export const takeOffShelves = (db: Supabase, libraryItemId: string) =>
  changeShelvesWith(db, libraryItemId, (now) => now.filter((p) => p.libraryItemId !== libraryItemId));

/** Writes, or removes, the note on the glass above it. */
export const noteOnShelves = (db: Supabase, libraryItemId: string, note: string | null) =>
  changeShelvesWith(db, libraryItemId, (now) => now.map((p) => (p.libraryItemId === libraryItemId ? { ...p, note } : p)));

/**
 * Saves the whole shelf — which products, their order and the note on each — in one
 * version-checked call. Saving a shelf that doesn't exist yet creates it with `name`.
 * Returns the shelf's id and new version.
 */
export async function saveShelfLayout(
  db: Supabase,
  shelf: { id: string; version: number } | null,
  placements: readonly ShelfPlacement[],
  name = 'My shelf',
): Promise<{ id: string; version: number }> {
  let target = shelf;
  if (!target) {
    const { data, error } = await db.from('collections').insert({ type: 'shelf', name }).select('id, version').single();
    if (error) throw error;
    target = data;
  }
  const { error } = await db.rpc('save_shelf_layout', {
    p_collection_id: target.id,
    p_library_item_ids: placements.map((p) => p.libraryItemId),
    p_notes: placements.map((p) => p.note?.trim() ?? ''),
    p_expected_version: target.version,
  });
  if (error) throw error;
  // claim_collection_version bumped the version; fetch it so a rename can follow.
  const { data: after, error: readError } = await db.from('collections').select('id, version').eq('id', target.id).single();
  if (readError) throw readError;
  return after;
}
