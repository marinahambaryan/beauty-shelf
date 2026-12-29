import type { JournalEntry } from '@/domain/journal';
import { monthRange } from '@/domain/journal';
import type { PickedPhoto } from '@/lib/photo-picker';
import type { Supabase } from '@/lib/supabase';
import { signPhotos, uploadPhoto } from './photos';

/** Private, like product-photos, and apart from it: "<user id>/<random>.jpg" (D130). */
export const JOURNAL_BUCKET = 'journal';

/** The small copy beside each photo, for the calendar and the thumbnails. Made by name, never saved in the database. */
export const thumbPathOf = (path: string) => path.replace(/\.jpg$/, '.s.jpg');

const ENTRY_SELECT = `
  id, day, at_time, note,
  journal_media(id, kind, path, width, height, sort_order),
  journal_products(id, library_item_id, kept_brand, kept_name, kept_category, sort_order)
` as const;

type Row = {
  id: string;
  day: string;
  at_time: string;
  note: string | null;
  journal_media: { id: string; kind: string; path: string; width: number | null; height: number | null; sort_order: number }[];
  journal_products: {
    id: string;
    library_item_id: string | null;
    kept_brand: string | null;
    kept_name: string | null;
    kept_category: NonNullable<JournalEntry['products'][number]['kept']>['category'] | null;
    sort_order: number;
  }[];
};

const inOrder = <T extends { sort_order: number }>(rows: readonly T[]) => [...rows].sort((a, b) => a.sort_order - b.sort_order);

/** Rows as entries, each photo with its links. One that can't be signed shows as a grey tile instead of failing the page. */
async function withLinks(db: Supabase, rows: readonly Row[]): Promise<JournalEntry[]> {
  const paths = rows.flatMap((r) => r.journal_media.flatMap((m) => [m.path, thumbPathOf(m.path)]));
  const urls = paths.length ? await signPhotos(db, paths, Date.now(), JOURNAL_BUCKET).catch(() => new Map<string, string>()) : new Map<string, string>();
  return rows.map((r) => ({
    id: r.id,
    day: r.day,
    time: r.at_time.slice(0, 5),
    note: r.note,
    // Videos come later; this version leaves one it doesn't know out.
    photos: inOrder(r.journal_media)
      .filter((m) => m.kind === 'photo')
      .map((m) => {
        const url = urls.get(m.path) ?? null;
        return { id: m.id, path: m.path, width: m.width, height: m.height, url, thumbUrl: urls.get(thumbPathOf(m.path)) ?? url };
      }),
    products: inOrder(r.journal_products).map((p) => ({
      id: p.id,
      libraryItemId: p.library_item_id,
      kept: p.kept_name ? { brand: p.kept_brand ?? '', name: p.kept_name, category: p.kept_category ?? 'other' } : null,
    })),
  }));
}

/** Everything saved in a month, "2026-12". */
export async function listJournalMonth(db: Supabase, month: string): Promise<JournalEntry[]> {
  const { from, before } = monthRange(month);
  const { data, error } = await db.from('journal_entries').select(ENTRY_SELECT).gte('day', from).lt('day', before).order('day').order('at_time');
  if (error) throw error;
  return withLinks(db, data);
}

/** One entry, or null when it isn't there any more. */
export async function getJournalEntry(db: Supabase, id: string): Promise<JournalEntry | null> {
  const { data, error } = await db.from('journal_entries').select(ENTRY_SELECT).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? ((await withLinks(db, [data]))[0] ?? null) : null;
}

/** The latest ones up to a day, for "Same as last evening". Enough to find one a while back; no photos needed. */
export async function listJournalUntil(db: Supabase, day: string): Promise<Pick<JournalEntry, 'id' | 'day' | 'time' | 'products'>[]> {
  const { data, error } = await db
    .from('journal_entries')
    .select('id, day, at_time, journal_products(id, library_item_id, sort_order)')
    .lte('day', day)
    .order('day', { ascending: false })
    .order('at_time', { ascending: false })
    .limit(60);
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    day: r.day,
    time: r.at_time.slice(0, 5),
    products: inOrder(r.journal_products).map((p) => ({ id: p.id, libraryItemId: p.library_item_id, kept: null })),
  }));
}

/** The latest entries with any of these products (every one you have of the same), for the product page. */
export async function listJournalOf(db: Supabase, libraryItemIds: readonly string[]): Promise<JournalEntry[]> {
  const { data, error } = await db
    .from('journal_entries')
    // `used` picks the entries; journal_products still lists all of theirs.
    .select(`${ENTRY_SELECT}, used:journal_products!inner(library_item_id)`)
    .in('used.library_item_id', [...libraryItemIds])
    .order('day', { ascending: false })
    .order('at_time', { ascending: false })
    .limit(100);
  if (error) throw error;
  return withLinks(db, data);
}

export type NewPhoto = PickedPhoto & { thumbUri: string };
type Uploaded = { path: string; width: number; height: number };

const remove = (db: Supabase, paths: readonly string[]) => db.storage.from(JOURNAL_BUCKET).remove(paths.flatMap((p) => [p, thumbPathOf(p)]));

/**
 * Uploads the photos, then saves them with `save`. When either doesn't work, what was uploaded is
 * taken away again, so nothing private stays behind that no entry shows.
 */
async function withPhotos<T>(db: Supabase, userId: string, photos: readonly NewPhoto[], save: (uploaded: Uploaded[]) => Promise<T>): Promise<T> {
  const done: Uploaded[] = [];
  try {
    for (const p of photos) {
      const path = await uploadPhoto(db, userId, p.uri, JOURNAL_BUCKET);
      done.push({ path, width: p.width, height: p.height });
      await uploadPhoto(db, userId, p.thumbUri, JOURNAL_BUCKET, thumbPathOf(path));
    }
    return await save(done);
  } catch (error) {
    if (done.length) await remove(db, done.map((d) => d.path)).catch(() => undefined);
    throw error;
  }
}

export const addJournalEntry = (
  db: Supabase,
  userId: string,
  input: { day: string; time: string; photos: readonly NewPhoto[]; libraryItemIds: readonly string[] },
): Promise<string> =>
  withPhotos(db, userId, input.photos, async (uploaded) => {
    const { data, error } = await db.rpc('add_journal_entry', {
      p_day: input.day,
      p_time: input.time,
      p_photos: uploaded,
      p_library_item_ids: [...input.libraryItemIds],
    });
    if (error) throw error;
    return data;
  });

export const addJournalPhotos = (db: Supabase, userId: string, entryId: string, photos: readonly NewPhoto[]): Promise<void> =>
  withPhotos(db, userId, photos, async (uploaded) => {
    const { error } = await db.rpc('add_journal_photos', { p_entry_id: entryId, p_photos: uploaded });
    if (error) throw error;
  });

export async function setJournalProducts(db: Supabase, entryId: string, libraryItemIds: readonly string[]): Promise<void> {
  const { error } = await db.rpc('set_journal_products', { p_entry_id: entryId, p_library_item_ids: [...libraryItemIds] });
  if (error) throw error;
}

export async function setJournalNote(db: Supabase, entryId: string, note: string): Promise<void> {
  const { data, error } = await db
    .from('journal_entries')
    .update({ note: note.trim() || null })
    .eq('id', entryId)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw Object.assign(new Error('journal_entry_gone'), { code: 'P0002' });
}

export async function removeJournalPhoto(db: Supabase, entryId: string, photoId: string): Promise<void> {
  const { error } = await db.rpc('remove_journal_photo', { p_entry_id: entryId, p_media_id: photoId });
  if (error) throw error;
  await clearDeletedPhotos(db);
}

/** Deletes the entry with its photos; your products aren't touched. */
export async function deleteJournalEntry(db: Supabase, entryId: string): Promise<void> {
  const { error } = await db.from('journal_entries').delete().eq('id', entryId);
  if (error) throw error;
  await clearDeletedPhotos(db);
}

/**
 * Deletes the files of photos that were taken off or deleted. The database lists them, and a line
 * goes only once its file has: when the connection drops in between, the next time finishes it.
 */
export async function clearDeletedPhotos(db: Supabase): Promise<void> {
  try {
    const { data } = await db.from('journal_files_to_delete').select('path').limit(100);
    const paths = (data ?? []).map((r) => r.path);
    if (!paths.length) return;
    const { error } = await remove(db, paths);
    if (error) return;
    await db.from('journal_files_to_delete').delete().in('path', paths);
  } catch {
    // Offline: next time.
  }
}
