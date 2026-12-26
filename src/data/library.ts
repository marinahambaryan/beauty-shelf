import type { Supabase } from '@/lib/supabase';
import type { PersonalProductInput } from '@/domain/validation';
import { variantText } from '@/domain/variant';
import { catalogImageUrl } from './images';
import { cutOutLater, cutoutPathOf, saveCutout } from './cutout';
import { removePhotos, signPhotos, uploadPhoto } from './photos';
import { archivePatch, isArchiveReason, todayISO } from '@/domain/library';
import type {
  ArchiveReason,
  OwnershipStatus,
  ProductCategory,
  RepurchaseIntent,
  UsageStatus,
  ItemPatch,
} from '@/domain/library';

export type LibraryEntry = {
  id: string;
  source: 'catalog' | 'personal';
  /** The catalogue shade/size this entry is, for catalog entries. */
  variantId: string | null;
  productId: string | null;
  /** The private product behind an entry that was added manually. */
  personalProductId: string | null;
  /** The catalogue shade or size it is, either way: its own, or the one an entry you added is linked to (D84). */
  catalogueVariantId: string | null;
  /** What they typed for a product they added, once the catalogue's name is shown instead (D83). */
  typedName: string | null;
  brand: string;
  name: string;
  variant: string | null;
  category: ProductCategory;
  /** What to show: the person's own photo (signed URL) or the catalogue's; see withPhotos (D63). */
  imageUrl: string | null;
  /** The photo shown is the person's own: it stands as a Polaroid (D63). */
  ownPhoto: boolean;
  /** The photo shown is the person's own, cut out of a shop's photo: it stands as a bottle (D85). */
  ownCutout: boolean;
  /** The own photo shown has a cut-out, whichever of the two they chose to show (D85). */
  hasCutout: boolean;
  /** Show the own photo as a Polaroid even when it has a cut-out (D85). */
  showPolaroid: boolean;
  /** Signed URLs of the own photo and its cut-out, when there's a cut-out to choose between (D85). */
  ownPhotoUrl: string | null;
  cutoutUrl: string | null;
  /** Added yourself and now in the catalogue: keep your Polaroid instead of the catalogue photo. */
  keepOwnPhoto: boolean;
  /**
   * The catalogue's photo went in as it was, not cut out, and waits for an admin (D87). Until it's
   * fixed, your own photo (and its cut-out) shows instead (D94).
   */
  catalogueNeedsReview: boolean;
  /** The person's own photo of this entry, in the private product-photos bucket. */
  photoPath: string | null;
  /** The photo given when a product was added manually, in the same bucket. */
  imagePath: string | null;
  /** The shop page a manually added product came from (Add from a link). */
  sourceUrl: string | null;
  ownershipStatus: OwnershipStatus;
  usageStatus: UsageStatus | null;
  rating: number | null;
  notes: string | null;
  repurchaseIntent: RepurchaseIntent | null;
  finishedAt: string | null;
  openedOn: string | null;
  lastsMonths: number | null;
  /** The date printed on the pack, that month's last day (D50). */
  packExpiresOn: string | null;
  /** Archived (D37): set when you're done with it in a way that isn't "used up". */
  archivedAt: string | null;
  archiveReason: ArchiveReason | null;
  archiveNote: string | null;
  /** Lent: who has it, and when to ask for it back. */
  lentTo: string | null;
  remindOn: string | null;
  /** On your list to buy again while you have it or after using it up (D42). Want is always on it. */
  onList: boolean;
  /** How many times you've used it up; counted by the database. */
  timesUsedUp: number;
  /** Credit for the catalogue photo and where its details came from (D43). */
  imageCredit: string | null;
  catalogSourceUrl: string | null;
  /** Whether everyone can find its catalogue product, or only the people who have it (D88). Null when not in the catalogue. */
  productIsPublic: boolean | null;
  /** Where it sits in your own order for its tab on Profile; null until you arrange it. */
  position: number | null;
  createdAt: string;
  updatedAt: string;
  /** When it arrived where it is, and when it went on your list (D111). */
  movedInAt: string | null;
  listedAt: string | null;
  version: number;
};

const LIBRARY_SELECT = `
  id, catalog_variant_id, personal_product_id, photo_path, ownership_status, usage_status, rating, notes, repurchase_intent,
  finished_at, opened_on, lasts_months, pack_expires_on, keep_own_photo, show_polaroid, position, created_at, updated_at, version,
  archived_at, archive_reason, archive_note, lent_to, remind_on, on_list, times_used_up, moved_in_at, listed_at,
  product_variants(label, image_url, product_id, products(name, category, image_url, image_credit, source_url, is_public, brands(name))),
  personal_products(brand_name, name, category, variant_label, image_path, source_url, linked_variant_id,
    linked:product_variants(label, image_url, product_id, products(name, image_url, image_needs_review, image_credit, source_url, is_public, brands(name))))
` as const;

export async function listLibrary(db: Supabase): Promise<LibraryEntry[]> {
  const { data, error } = await db
    .from('library_items')
    .select(LIBRARY_SELECT)
    .order('updated_at', { ascending: false });
  if (error) throw error;

  const entries: LibraryEntry[] = (data ?? []).map((row) => {
    const base = {
      id: row.id,
      photoPath: row.photo_path,
      ownershipStatus: row.ownership_status,
      usageStatus: row.usage_status,
      rating: row.rating,
      notes: row.notes,
      repurchaseIntent: row.repurchase_intent,
      finishedAt: row.finished_at,
      openedOn: row.opened_on,
      lastsMonths: row.lasts_months,
      packExpiresOn: row.pack_expires_on,
      keepOwnPhoto: row.keep_own_photo,
      catalogueNeedsReview: false,
      showPolaroid: row.show_polaroid,
      ownPhoto: false,
      ownCutout: false,
      hasCutout: false,
      ownPhotoUrl: null,
      cutoutUrl: null,
      archivedAt: row.archived_at,
      archiveReason: isArchiveReason(row.archive_reason) ? row.archive_reason : null,
      archiveNote: row.archive_note,
      lentTo: row.lent_to,
      remindOn: row.remind_on,
      onList: row.on_list,
      timesUsedUp: row.times_used_up,
      position: row.position,
      createdAt: row.created_at,
      movedInAt: row.moved_in_at,
      listedAt: row.listed_at,
      updatedAt: row.updated_at,
      version: row.version,
    };
    const v = row.product_variants;
    if (v?.products) {
      return {
        ...base,
        source: 'catalog' as const,
        variantId: row.catalog_variant_id,
        catalogueVariantId: row.catalog_variant_id,
        typedName: null,
        productId: v.product_id,
        personalProductId: null,
        brand: v.products.brands?.name ?? '',
        name: v.products.name,
        variant: v.label,
        category: v.products.category,
        imageUrl: catalogImageUrl(v.image_url ?? v.products.image_url),
        imagePath: null,
        sourceUrl: null,
        imageCredit: v.image_url ? null : v.products.image_credit,
        catalogSourceUrl: v.products.source_url,
        productIsPublic: v.products.is_public,
      };
    }
    const p = row.personal_products;
    // Once the catalogue has it (D38), it shows the catalogue photo and everyone's ratings;
    // your own photo only if you chose to keep your Polaroid (D63, withPhotos).
    const linked = p?.linked ?? null;
    return {
      ...base,
      source: 'personal' as const,
      variantId: null,
      catalogueVariantId: p?.linked_variant_id ?? null,
      typedName: linked && p?.name && p.name !== linked.products?.name ? p.name : null,
      productId: linked?.product_id ?? null,
      personalProductId: row.personal_product_id,
      // Once it's in the catalogue, the catalogue's name (D83): an admin's fix or merge reaches
      // everyone who has it. Until then, what they typed.
      brand: linked?.products?.brands?.name ?? p?.brand_name ?? '',
      name: linked?.products?.name ?? p?.name ?? '',
      variant: (linked ? linked.label : null) ?? p?.variant_label ?? null,
      category: p?.category ?? 'other',
      imageUrl: linked ? catalogImageUrl(linked.image_url ?? linked.products?.image_url ?? null) : null,
      catalogueNeedsReview: Boolean(linked && !linked.image_url && linked.products?.image_needs_review),
      imagePath: p?.image_path ?? null,
      sourceUrl: p?.source_url ?? null,
      imageCredit: linked && !linked.image_url ? (linked.products?.image_credit ?? null) : null,
      catalogSourceUrl: linked?.products?.source_url ?? null,
      productIsPublic: linked?.products?.is_public ?? null,
    };
  });
  return withPhotos(db, entries);
}

/**
 * Own photos live in a private bucket, so each is shown through a short-lived signed URL,
 * fetched in one request for the whole library. A photo that can't be signed falls back
 * to the catalogue image (or the neutral stand-in) rather than failing the list.
 * Which own photo is shown is `shownOwnPhotoPath` (D63).
 */
async function withPhotos(db: Supabase, entries: LibraryEntry[]): Promise<LibraryEntry[]> {
  const shown = entries.map(shownOwnPhotoPath).filter((p): p is string => Boolean(p));
  // Each photo's cut-out is signed too (D85): one that doesn't exist simply gets no URL.
  const paths = [...new Set(shown.flatMap((p) => [p, cutoutPathOf(p)].filter((x): x is string => Boolean(x))))];
  if (!paths.length) return entries;
  const urls = await signPhotos(db, paths).catch(() => new Map<string, string>());
  return entries.map((e) => photoToShow(e, urls));
}

/** Which of an entry's own photo and its cut-out to show, given the signed URLs (D63, D85). */
export function photoToShow(e: LibraryEntry, urls: Map<string, string>): LibraryEntry {
  const path = shownOwnPhotoPath(e);
  if (!path) return e;
  const url = urls.get(path);
  const cut = cutoutPathOf(path);
  const cutUrl = cut ? urls.get(cut) : undefined;
  const both = { ownPhotoUrl: url ?? null, cutoutUrl: cutUrl ?? null };
  if (cutUrl && (!e.showPolaroid || !url)) return { ...e, ...both, imageUrl: cutUrl, ownPhoto: false, ownCutout: true, hasCutout: Boolean(url) };
  return url ? { ...e, ...both, imageUrl: url, ownPhoto: true, hasCutout: Boolean(cutUrl) } : e;
}

/** The person's own photo wins over the one given when added manually. */
export const ownPhotoPath = (e: Pick<LibraryEntry, 'photoPath' | 'imagePath'>) => e.photoPath ?? e.imagePath;

/**
 * The own photo to show, if any (D63). A product you added yourself shows yours until the
 * catalogue has it; then the catalogue photo, unless you chose to keep your Polaroid. A photo
 * you set on a catalogue product is always shown: you chose it over the catalogue's.
 */
export function shownOwnPhotoPath(
  e: Pick<LibraryEntry, 'source' | 'productId' | 'photoPath' | 'imagePath' | 'keepOwnPhoto' | 'imageUrl'> &
    Partial<Pick<LibraryEntry, 'catalogueNeedsReview'>>,
): string | null {
  const own = ownPhotoPath(e);
  // Approved, with a catalogue photo to show instead (an approval without one keeps yours). A
  // catalogue photo that went in uncut, waiting for an admin, doesn't replace yours (D94).
  if (e.source === 'personal' && e.productId && e.imageUrl && !e.keepOwnPhoto && !(own && e.catalogueNeedsReview)) return null;
  return own;
}

export type LibraryCounts = Record<OwnershipStatus | 'all', number>;

export async function libraryCounts(db: Supabase): Promise<LibraryCounts> {
  const { data, error } = await db.from('library_items').select('ownership_status');
  if (error) throw error;
  const counts: LibraryCounts = { all: 0, owned: 0, wishlist: 0, finished: 0 };
  for (const r of data ?? []) {
    counts.all += 1;
    counts[r.ownership_status] += 1;
  }
  return counts;
}

/** Never duplicates: returns { created: false } with the existing entry's id (brief §6). */
export async function addVariantToLibrary(
  db: Supabase,
  input: { variantId: string; status: OwnershipStatus; usage?: UsageStatus | null; notes?: string | null },
): Promise<{ libraryItemId: string; created: boolean }> {
  const { data, error } = await db.rpc('add_variant_to_library', {
    p_variant_id: input.variantId,
    p_status: input.status,
    p_usage: input.usage ?? undefined,
    p_notes: input.notes ?? undefined,
    // Used up today means the phone's today, not the database's UTC day (D104).
    p_finished_at: input.status === 'finished' ? todayISO() : undefined,
  });
  if (error) throw error;
  const row = data?.[0];
  if (!row) throw new Error('add_variant_to_library returned no row');
  return { libraryItemId: row.library_item_id, created: row.created };
}

export async function createPersonalProduct(
  db: Supabase,
  input: {
    brand: string;
    name: string;
    category: ProductCategory;
    status: OwnershipStatus;
    shade?: string | null;
    size?: string | null;
    notes?: string | null;
    imagePath?: string | null;
    sourceUrl?: string | null;
    imageFromShop?: boolean;
  },
): Promise<string> {
  const { data, error } = await db.rpc('create_personal_product', {
    p_brand_name: input.brand,
    p_name: input.name,
    p_category: input.category,
    p_status: input.status,
    p_shade_name: input.shade ?? undefined,
    p_size_label: input.size ?? undefined,
    p_variant_label: variantText(input.shade, input.size) ?? undefined,
    p_notes: input.notes ?? undefined,
    p_image_path: input.imagePath ?? undefined,
    p_source_url: input.sourceUrl ?? undefined,
    p_image_from_shop: input.imageFromShop ?? undefined,
    p_finished_at: input.status === 'finished' ? todayISO() : undefined,
  });
  if (error) throw error;
  return data;
}

/**
 * Saves the editor's changes only if nobody else changed the item since it was loaded
 * (the version check). A stale save raises 'version_conflict'; a deleted item, not_found.
 */
export async function updateLibraryItem(
  db: Supabase,
  input: { id: string; version: number; patch: ItemPatch & { photo_path?: string | null } },
): Promise<number> {
  const { data, error } = await db
    .from('library_items')
    .update(input.patch)
    .eq('id', input.id)
    .eq('version', input.version)
    .select('version')
    .maybeSingle();
  if (error) throw error;
  if (data) return data.version;
  const { data: still } = await db.from('library_items').select('id').eq('id', input.id).maybeSingle();
  if (still) throw new Error('version_conflict');
  throw Object.assign(new Error('not found'), { code: 'P0002' });
}

/**
 * Out of Have, and only that: the ones you used up before stay counted and dated (D127). The
 * database does it in one step (take_out_of_have). One that doesn't have that yet can't put it
 * back in Empties without counting it once more, so there the product is archived instead.
 */
export async function takeOutOfHave(db: Supabase, entry: Pick<LibraryEntry, 'id' | 'version'>): Promise<'empties' | 'archived'> {
  const { error } = await db.rpc('take_out_of_have', { p_library_item_id: entry.id, p_expected_version: entry.version });
  if (!error) return 'empties';
  if (error.code !== 'PGRST202') throw error;
  await updateLibraryItem(db, { id: entry.id, version: entry.version, patch: archivePatch() });
  return 'archived';
}

/** Deletes the entry (memberships and history cascade in the database). */
export async function deleteLibraryItem(db: Supabase, id: string) {
  const { error } = await db.from('library_items').delete().eq('id', id);
  if (error) throw error;
}

/** Uploads the photo first (if any), then creates the product; a failed create removes the photo again. */
export async function addManually(
  db: Supabase,
  userId: string,
  input: PersonalProductInput & {
    photoUri: string | null;
    sourceUrl?: string | null;
    imageFromShop?: boolean;
    /** Its cut-out, already made on the form (D90): saved as is instead of made again. */
    cutoutBase64?: string | null;
  },
): Promise<string> {
  const imagePath = input.photoUri ? await uploadPhoto(db, userId, input.photoUri) : null;
  let id: string;
  try {
    id = await createPersonalProduct(db, { ...input, imagePath });
  } catch (error) {
    await removePhotos(db, [imagePath]);
    throw error;
  }
  // A shop's or a found photo is taken off its background, in the background (D85).
  if (input.imageFromShop && imagePath && input.cutoutBase64) await saveCutout(db, imagePath, input.cutoutBase64);
  else if (input.imageFromShop && imagePath && input.photoUri) cutOutLater(db, imagePath, input.photoUri);
  return id;
}

/**
 * What Add it yourself also asked (opened, used up, rating…), applied to the new entry right
 * after it's created, using the version it was created with.
 */
export async function applyToNewItem(db: Supabase, id: string, patch: ItemPatch) {
  if (!Object.keys(patch).length) return;
  const { data, error } = await db.from('library_items').select('version').eq('id', id).single();
  if (error) throw error;
  await updateLibraryItem(db, { id, version: data.version, patch });
}

/**
 * Sets (uri) or removes (null) the person's own photo of an entry. The new file is uploaded
 * before the row changes, and the old one is removed only once nothing points at it.
 */
export async function setPhoto(
  db: Supabase,
  userId: string,
  entry: LibraryEntry,
  uri: string | null,
  options: { fromShop?: boolean } = {},
) {
  const next = uri ? await uploadPhoto(db, userId, uri) : null;
  try {
    // One that came with "Make it one" is on the entry, and shows before the product's own.
    if (entry.personalProductId && !entry.photoPath) {
      // A product added manually keeps its one photo on the product itself.
      const { error } = await db.from('personal_products').update({ image_path: next }).eq('id', entry.personalProductId);
      if (error) throw error;
    } else {
      await updateLibraryItem(db, { id: entry.id, version: entry.version, patch: { photo_path: next } });
    }
  } catch (error) {
    await removePhotos(db, [next]);
    throw error;
  }
  await removePhotos(db, [entry.photoPath ?? entry.imagePath]);
  if (options.fromShop && next && uri) cutOutLater(db, next, uri);
}

/** Saves your own order for one Profile tab, first to last (D27). Not an edit: versions stay. */
export async function setLibraryOrder(db: Supabase, status: OwnershipStatus, ids: readonly string[]) {
  const { error } = await db.rpc('set_library_order', { p_status: status, p_item_ids: [...ids] });
  if (error) throw error;
}

/** Your library now: everything that isn't archived (Empties · Have · Want, the routine, reminders). */
export const isActive = (e: Pick<LibraryEntry, 'archivedAt'>) => !e.archivedAt;

/**
 * "Make it one" (D84): two entries that turned out to be the same product become one. The one
 * kept gets what only the other had (note, rating, dates, photo, on your list); the other is
 * deleted. Nothing typed is lost: notes are joined.
 */
export async function combineEntries(db: Supabase, keepId: string, dropId: string): Promise<void> {
  const { data, error } = await db
    .from('library_items')
    .select('id, version, ownership_status, notes, rating, opened_on, finished_at, lasts_months, pack_expires_on, repurchase_intent, on_list, photo_path, personal_products(image_path)')
    .in('id', [keepId, dropId]);
  if (error) throw error;
  const keep = data?.find((r) => r.id === keepId);
  const drop = data?.find((r) => r.id === dropId);
  if (!keep || !drop) throw Object.assign(new Error('not found'), { code: 'P0002' });

  const patch: ItemPatch & { photo_path?: string | null } = {};
  const notes = [keep.notes, drop.notes].map((n) => n?.trim()).filter((n): n is string => Boolean(n));
  if (notes.length === 2 && notes[0] !== notes[1]) patch.notes = `${notes[0]}\n\n${notes[1]}`.slice(0, 5000);
  else if (!keep.notes?.trim() && notes[0]) patch.notes = notes[0];
  if (keep.rating == null && drop.rating != null) patch.rating = drop.rating;
  if (keep.ownership_status !== 'wishlist') {
    if (!keep.opened_on && drop.opened_on) patch.opened_on = drop.opened_on;
    if (keep.lasts_months == null && drop.lasts_months != null) patch.lasts_months = drop.lasts_months;
    if (!keep.pack_expires_on && drop.pack_expires_on) patch.pack_expires_on = drop.pack_expires_on;
  }
  if (keep.ownership_status === 'finished') {
    if (!keep.finished_at && drop.finished_at) patch.finished_at = drop.finished_at;
    if (!keep.repurchase_intent && drop.repurchase_intent) patch.repurchase_intent = drop.repurchase_intent;
  }
  // Wanting it while having it is "on your list to buy again" (D42).
  if (!keep.on_list && (drop.on_list || (drop.ownership_status === 'wishlist' && keep.ownership_status !== 'wishlist'))) patch.on_list = true;
  // Their photo moves across if the one kept has none.
  const keepPhoto = keep.photo_path ?? keep.personal_products?.image_path ?? null;
  const dropPhoto = drop.photo_path ?? drop.personal_products?.image_path ?? null;
  const moved = !keepPhoto && dropPhoto ? dropPhoto : null;
  if (moved) patch.photo_path = moved;

  if (Object.keys(patch).length) await updateLibraryItem(db, { id: keep.id, version: keep.version, patch });
  await deleteLibraryItem(db, drop.id);
  await removePhotos(db, [drop.photo_path, drop.personal_products?.image_path].filter((x) => x && x !== moved));
}
