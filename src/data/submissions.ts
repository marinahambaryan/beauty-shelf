import type { Submission } from '@/domain/submissions';
import type { Supabase } from '@/lib/supabase';

/** The latest submission of a product added manually, or null if it was never sent. */
export async function getSubmission(db: Supabase, personalProductId: string): Promise<Submission | null> {
  const { data, error } = await db
    .from('catalog_submissions')
    .select('status, review_note')
    .eq('personal_product_id', personalProductId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? { status: data.status, reviewNote: data.review_note } : null;
}

export async function sendToCatalogue(
  db: Supabase,
  input: {
    personalProductId: string;
    note?: string | null;
    pageImages?: string[];
    barcode?: string | null;
    /** They agreed that their own photo may become the catalogue photo (D70). */
    sharePhoto?: boolean;
    /** Shops kept on Find it online, for Where to buy (D81). */
    links?: { url: string; shop: string }[];
    /** Added with only a product type for a name ("toner"): flagged for admins (D82). */
    shortName?: boolean;
  },
): Promise<void> {
  // Straight into the catalogue, no review first (D81); admins check what was added afterwards.
  const { data: productId, error } = await db.rpc('add_to_catalogue', {
    p_personal_product_id: input.personalProductId,
    p_links: input.links?.length ? input.links : undefined,
    p_page_image_urls: input.pageImages?.length ? input.pageImages : undefined,
    p_barcode: input.barcode ?? undefined,
    p_share_photo: input.sharePhoto ?? false,
    p_short_name: input.shortName ?? false,
  });
  if (error) throw error;
  if (typeof productId === 'string') catalogueTheirPhoto(db, productId);
}

/**
 * The photo it was added with becomes the catalogue's if the product has none yet (D87): a
 * photo found online, or their own when they said yes. Done by the catalogue-photo function in
 * the background; if it fails, the catalogue just has no photo yet and an admin can add one.
 */
function catalogueTheirPhoto(db: Supabase, productId: string) {
  void db.functions.invoke('catalogue-photo', { method: 'POST', body: { product_id: productId } }).catch(() => undefined);
}

/**
 * A product someone adds themselves joins the catalogue straight away (D81). From a link it
 * carries the page's photo addresses and barcode for admins. Best effort: the product is
 * already in the library, so a failure never undoes that; the product page offers it again.
 */
export async function addNewToCatalogue(
  db: Supabase,
  libraryItemId: string,
  extra: { pageImages: string[]; barcode: string | null; sharePhoto?: boolean; links?: { url: string; shop: string }[]; shortName?: boolean },
): Promise<boolean> {
  const { data } = await db.from('library_items').select('personal_product_id').eq('id', libraryItemId).maybeSingle();
  if (!data?.personal_product_id) return false;
  try {
    await sendToCatalogue(db, { personalProductId: data.personal_product_id, ...extra });
    return true;
  } catch {
    return false;
  }
}

/** Something's wrong with a catalogue product: the admin console lists it with its reasons (D81, D123). */
export type ReportReason = 'wrong_photo' | 'duplicate' | 'wrong_details' | 'other';
export async function reportProduct(db: Supabase, productId: string, reason: ReportReason): Promise<void> {
  const { error } = await db.rpc('report_product', { p_product_id: productId, p_reason: reason });
  if (error) throw error;
}
