import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { CATEGORIES, type ProductCategory } from '@/domain/library';
import type { Supabase } from '@/lib/supabase';

/** Which product it looks like when its name isn't printed: a guess, asked about before it's used (D77). */
export type PackGuess = { brand: string; name: string };

/** What the read-pack server function read off a product's photo (D65). Any part can be missing. */
export type PackRead = {
  brand: string | null;
  name: string | null;
  variant: string | null;
  category: ProductCategory | null;
  guess: PackGuess | null;
};

/** Why a photo wasn't read, so the form can say so instead of staying silently empty. */
/** `unavailable`: the reader couldn't be reached at all (server down, offline): not the photo's fault. */
export type PackReadFailure = 'not_configured' | 'too_many_reads' | 'timeout' | 'unavailable' | 'failed';

export type PackResult = { ok: true; read: PackRead } | { ok: false; reason: PackReadFailure };

/** Long edge sent for reading: enough for the print on a pack, small enough to send quickly. */
const READ_EDGE = 1024;
/** The server gives the reader 20 s; past this the form says so instead of spinning forever. */
const READ_TIMEOUT_MS = 30_000;

/** Sends a smaller copy of the photo to be read, and returns what's printed on the pack, or why it couldn't. */
export async function readPack(db: Supabase, uri: string): Promise<PackResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<PackResult>((resolve) => {
    timer = setTimeout(() => resolve({ ok: false, reason: 'timeout' }), READ_TIMEOUT_MS);
  });
  try {
    return await Promise.race([read(db, uri), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function read(db: Supabase, uri: string): Promise<PackResult> {
  try {
    const image = await ImageManipulator.manipulate(uri).resize({ width: READ_EDGE }).renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
    if (!saved.base64) return { ok: false, reason: 'failed' };
    const { data, error } = await db.functions.invoke<PackRead>('read-pack', { method: 'POST', body: { image: saved.base64 } });
    if (error) {
      if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError) return { ok: false, reason: 'unavailable' };
      if (error instanceof FunctionsHttpError && [502, 503, 504].includes((error.context as Response).status)) {
        return { ok: false, reason: 'unavailable' };
      }
      const body = error instanceof FunctionsHttpError ? await (error.context as Response).json().catch(() => null) : null;
      const code = body && typeof body.error === 'string' ? body.error : '';
      return { ok: false, reason: code === 'not_configured' || code === 'too_many_reads' ? code : 'failed' };
    }
    if (!data) return { ok: false, reason: 'failed' };
    const category = data.category && (CATEGORIES as readonly string[]).includes(data.category) ? data.category : null;
    const g = data.guess;
    const guess = !data.name && g && typeof g.brand === 'string' && typeof g.name === 'string' && g.brand.trim() && g.name.trim() ? { brand: g.brand.trim(), name: g.name.trim() } : null;
    return { ok: true, read: { brand: data.brand ?? null, name: data.name ?? null, variant: data.variant ?? null, category, guess } };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

/** What to tell the person when a photo couldn't be read. */
export function packReadMessage(reason: PackReadFailure): string {
  switch (reason) {
    case 'not_configured':
      return 'Reading photos isn’t set up yet. Type the brand and name.';
    case 'timeout':
      return 'Reading the photo took too long. Check your connection, or type the brand and name.';
    case 'unavailable':
      return 'Reading photos isn’t available right now. Type the brand and name.';
    case 'too_many_reads':
      return 'You’ve read a lot of photos today. Type the brand and name, or try again tomorrow.';
    default:
      return 'We couldn’t read this photo. Type the brand and name.';
  }
}
