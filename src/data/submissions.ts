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
    note: string | null;
    pageImages?: string[];
    barcode?: string | null;
    /** They agreed that their own photo may become the catalogue photo (D70). */
    sharePhoto?: boolean;
  },
): Promise<void> {
  const { error } = await db.rpc('submit_personal_product', {
    p_personal_product_id: input.personalProductId,
    p_note: input.note ?? undefined,
    p_page_image_urls: input.pageImages?.length ? input.pageImages : undefined,
    p_barcode: input.barcode ?? undefined,
    p_share_photo: input.sharePhoto ?? undefined,
  });
  if (error) throw error;
}

/**
 * A product someone adds themselves goes to review for the catalogue unless they switch
 * "Share with everyone" off (D38, D56). From a link it carries the page's photo addresses
 * and barcode for the reviewer. Best effort: the product is already in the library, so a
 * failed suggestion never undoes that.
 */
export async function suggestNew(
  db: Supabase,
  libraryItemId: string,
  extra: { pageImages: string[]; barcode: string | null; sharePhoto?: boolean },
): Promise<boolean> {
  const { data } = await db.from('library_items').select('personal_product_id').eq('id', libraryItemId).maybeSingle();
  if (!data?.personal_product_id) return false;
  try {
    await sendToCatalogue(db, { personalProductId: data.personal_product_id, note: null, ...extra });
    return true;
  } catch {
    return false;
  }
}
