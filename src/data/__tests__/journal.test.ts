import type { Supabase } from '@/lib/supabase';
import { toAppError } from '@/lib/errors';
import { addJournalEntry, clearDeletedPhotos, deleteJournalEntry, listJournalMonth, listJournalUntil, setJournalNote, thumbPathOf } from '../journal';
import { forgetSignedPhotos } from '../photos';

type Answer = { data: unknown; error: unknown };

/** A small stand-in for Supabase: writes down every call and answers each table from a script. */
function fakeDb({ tables = {}, rpc = { data: 'new-id', error: null }, failUploadAt, removeError = null }: { tables?: Record<string, Answer>; rpc?: Answer; failUploadAt?: number; removeError?: unknown } = {}) {
  const calls: string[] = [];
  let uploads = 0;
  const from = (table: string) => {
    const steps: string[] = [];
    const chain: Record<string, unknown> = {};
    for (const m of ['select', 'gte', 'lt', 'lte', 'eq', 'in', 'order', 'limit', 'update', 'delete', 'maybeSingle']) {
      chain[m] = (...args: unknown[]) => {
        if (m !== 'select' && m !== 'order') steps.push(`${m}(${args.map((a) => JSON.stringify(a)).join()})`);
        return chain;
      };
    }
    chain.then = (resolve: (v: unknown) => void) => {
      calls.push(`${table} ${steps.join(' ')}`.trim());
      resolve(tables[table] ?? { data: null, error: null });
    };
    return chain;
  };
  const db = {
    from,
    rpc: async (name: string, args: unknown) => {
      calls.push(`rpc ${name} ${JSON.stringify(args)}`);
      return rpc;
    },
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string) => {
          uploads += 1;
          calls.push(`upload ${bucket} ${path.replace(/\/.*?(\.s)?\.jpg$/, '/*$1.jpg')}`);
          return { error: uploads === failUploadAt ? new Error('failed to fetch') : null };
        },
        remove: async (paths: string[]) => {
          calls.push(`remove ${bucket} ${paths.length}`);
          return { error: removeError };
        },
        createSignedUrls: async (paths: string[]) => ({
          data: paths.filter((p) => !p.includes('nothumb.s')).map((path) => ({ path, signedUrl: `https://${bucket}/${path}` })),
          error: null,
        }),
      }),
    },
  };
  return { db: db as unknown as Supabase, calls };
}

const photo = { uri: 'file:///a.jpg', thumbUri: 'file:///s.jpg', width: 1200, height: 1600 };
const input = { day: '2026-12-27', time: '19:40', photos: [photo], libraryItemIds: ['a', 'b'] };

beforeEach(() => {
  forgetSignedPhotos();
  global.fetch = jest.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(8) })) as never;
});

describe('saving an entry', () => {
  it('uploads each photo with its small copy to the journal bucket, then saves', async () => {
    const { db, calls } = fakeDb();
    await expect(addJournalEntry(db, 'u', input)).resolves.toBe('new-id');
    expect(calls.slice(0, 2)).toEqual(['upload journal u/*.jpg', 'upload journal u/*.s.jpg']);
    expect(calls[2]).toMatch(/^rpc add_journal_entry \{"p_day":"2026-12-27","p_time":"19:40","p_photos":\[\{"path":"u\/[^"]+\.jpg","width":1200,"height":1600\}\],"p_library_item_ids":\["a","b"\]\}$/);
    expect(calls).toHaveLength(3);
  });
  it('takes the photos away again when saving fails', async () => {
    const { db, calls } = fakeDb({ rpc: { data: null, error: { message: 'journal_future_day', code: 'P0001' } } });
    await expect(addJournalEntry(db, 'u', input)).rejects.toMatchObject({ message: 'journal_future_day' });
    expect(calls.at(-1)).toBe('remove journal 2');
  });
  it('and when a later photo does not upload: nothing is saved', async () => {
    const { db, calls } = fakeDb({ failUploadAt: 3 });
    await expect(addJournalEntry(db, 'u', { ...input, photos: [photo, photo] })).rejects.toThrow('failed to fetch');
    expect(calls.at(-1)).toBe('remove journal 2');
    expect(calls.some((c) => c.startsWith('rpc'))).toBe(false);
  });
  it('without photos nothing is uploaded', async () => {
    const { db, calls } = fakeDb();
    await addJournalEntry(db, 'u', { ...input, photos: [] });
    expect(calls).toHaveLength(1);
  });
});

describe('reading', () => {
  const row = {
    id: 'e',
    day: '2026-12-27',
    at_time: '19:40:00',
    note: null,
    journal_media: [
      { id: 'm2', kind: 'photo', path: 'u/nothumb.jpg', width: 1, height: 1, sort_order: 1 },
      { id: 'v', kind: 'video', path: 'u/v.mp4', width: 1, height: 1, sort_order: 2 },
      { id: 'm1', kind: 'photo', path: 'u/one.jpg', width: 1, height: 1, sort_order: 0 },
    ],
    journal_products: [
      { id: 'p2', library_item_id: null, kept_brand: 'Old', kept_name: 'Balm', kept_category: 'skincare', sort_order: 1 },
      { id: 'p1', library_item_id: 'a', kept_brand: null, kept_name: null, kept_category: null, sort_order: 0 },
    ],
  };
  it('a month: its days only, photos and products in order, the photo itself when it has no small copy', async () => {
    const { db, calls } = fakeDb({ tables: { journal_entries: { data: [row], error: null } } });
    const [entry] = await listJournalMonth(db, '2026-12');
    expect(calls[0]).toBe('journal_entries gte("day","2026-12-01") lt("day","2027-01-01")');
    expect(entry!.time).toBe('19:40');
    expect(entry!.photos.map((p) => [p.id, p.url, p.thumbUrl])).toEqual([
      ['m1', 'https://journal/u/one.jpg', 'https://journal/u/one.s.jpg'],
      ['m2', 'https://journal/u/nothumb.jpg', 'https://journal/u/nothumb.jpg'],
    ]);
    expect(entry!.products).toEqual([
      { id: 'p1', libraryItemId: 'a', kept: null },
      { id: 'p2', libraryItemId: null, kept: { brand: 'Old', name: 'Balm', category: 'skincare' } },
    ]);
  });
  it('the ones up to a day', async () => {
    const { db, calls } = fakeDb({ tables: { journal_entries: { data: [row], error: null } } });
    expect((await listJournalUntil(db, '2026-12-27'))[0]!.products[0]!.libraryItemId).toBe('a');
    expect(calls[0]).toBe('journal_entries lte("day","2026-12-27") limit(60)');
  });
});

describe('notes and deleting', () => {
  it('an emptied note is no note; one on an entry that is gone says so', async () => {
    const there = fakeDb({ tables: { journal_entries: { data: { id: 'e' }, error: null } } });
    await setJournalNote(there.db, 'e', '  ');
    expect(there.calls[0]).toContain('update({"note":null})');
    const gone = await setJournalNote(fakeDb().db, 'e', 'hi').catch((e: unknown) => toAppError(e));
    expect(gone).toEqual({ kind: 'not_found', message: 'That isn’t in your Journal any more.' });
  });
  it('deletes the files, with their small copies, then their lines', async () => {
    const { db, calls } = fakeDb({ tables: { journal_files_to_delete: { data: [{ path: 'u/a.jpg' }], error: null } } });
    await deleteJournalEntry(db, 'e');
    expect(calls).toEqual(['journal_entries delete() eq("id","e")', 'journal_files_to_delete limit(100)', 'remove journal 2', 'journal_files_to_delete delete() in("path",["u/a.jpg"])']);
    expect(thumbPathOf('u/a.jpg')).toBe('u/a.s.jpg');
  });
  it('keeps the lines while the files could not be deleted', async () => {
    const { db, calls } = fakeDb({ removeError: new Error('offline'), tables: { journal_files_to_delete: { data: [{ path: 'u/a.jpg' }], error: null } } });
    await clearDeletedPhotos(db);
    expect(calls.at(-1)).toBe('remove journal 2');
  });
});
