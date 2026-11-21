import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { CATEGORIES, type ProductCategory } from '@/domain/library';
import type { Supabase } from '@/lib/supabase';

/** What the read-pack server function read off a product's photo (D65). Any part can be missing. */
export type PackRead = { brand: string | null; name: string | null; variant: string | null; category: ProductCategory | null };

/** Long edge sent for reading: enough for the print on a pack, small enough to send quickly. */
const READ_EDGE = 1024;

/**
 * Sends a smaller copy of the photo to be read, and returns what's printed on the pack.
 * Returns null when reading isn't set up, the daily limit is reached or anything fails:
 * the form then just stays as it is.
 */
export async function readPack(db: Supabase, uri: string): Promise<PackRead | null> {
  try {
    const image = await ImageManipulator.manipulate(uri).resize({ width: READ_EDGE }).renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
    if (!saved.base64) return null;
    const { data, error } = await db.functions.invoke<PackRead>('read-pack', { method: 'POST', body: { image: saved.base64 } });
    if (error || !data) return null;
    const category = data.category && (CATEGORIES as readonly string[]).includes(data.category) ? data.category : null;
    return { brand: data.brand ?? null, name: data.name ?? null, variant: data.variant ?? null, category };
  } catch {
    return null;
  }
}
