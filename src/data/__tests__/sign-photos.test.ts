import { forgetSignedPhotos, signPhotos } from '../photos';

// A stand-in for Supabase storage: counts what it's asked to sign; "missing" paths have no file.
const fakeDb = () => {
  const calls: string[][] = [];
  let n = 0;
  const db = {
    storage: {
      from: () => ({
        createSignedUrls: async (paths: string[]) => {
          calls.push(paths);
          n += 1;
          return {
            data: paths
              .filter((p) => !p.includes('missing'))
              .map((p) => ({ path: p, signedUrl: `https://x/storage/v1/object/sign/product-photos/${p}?token=${n}` })),
            error: null,
          };
        },
      }),
    },
  };
  return { db: db as never, calls };
};

describe('signPhotos (D106)', () => {
  beforeEach(() => forgetSignedPhotos());

  it('reuses a link with time left and signs only new paths', async () => {
    const { db, calls } = fakeDb();
    const t0 = 1_000_000;
    const first = await signPhotos(db, ['u/a.jpg', 'u/b.jpg'], t0);
    const second = await signPhotos(db, ['u/a.jpg', 'u/b.jpg', 'u/c.jpg'], t0 + 60_000);
    expect(second.get('u/a.jpg')).toBe(first.get('u/a.jpg'));
    expect(calls).toEqual([['u/a.jpg', 'u/b.jpg'], ['u/c.jpg']]);
    await signPhotos(db, ['u/a.jpg'], t0 + 2 * 60_000);
    expect(calls).toHaveLength(2);
  });

  it('signs again with under 15 minutes left, and never keeps a path with no file', async () => {
    const { db, calls } = fakeDb();
    const t0 = 1_000_000;
    await signPhotos(db, ['u/a.jpg', 'u/missing.cut.png'], t0);
    const later = await signPhotos(db, ['u/a.jpg', 'u/missing.cut.png'], t0 + 46 * 60_000);
    expect(calls).toEqual([['u/a.jpg', 'u/missing.cut.png'], ['u/a.jpg', 'u/missing.cut.png']]);
    expect(later.has('u/missing.cut.png')).toBe(false);
  });
});
