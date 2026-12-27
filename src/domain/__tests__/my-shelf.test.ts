import { closeSparePatch, menuActsOn, openSparePatch, outOfHaveRemoves, spareCount, spareLine, splitHave, type Had } from '@/domain/my-shelf';

let n = 0;
const entry = (over: Partial<Had> = {}): Had => {
  n += 1;
  return {
    id: `e${n}`,
    catalogueVariantId: `v${n}`,
    brand: 'Anua',
    name: `Product ${n}`,
    variant: null,
    ownershipStatus: 'owned',
    usageStatus: null,
    openedOn: null,
    packExpiresOn: null,
    archivedAt: null,
    createdAt: `2026-11-${String(n).padStart(2, '0')}T10:00:00Z`,
    movedInAt: null,
    ...over,
  };
};
const none = new Set<string>();
const ids = (items: readonly Had[]) => items.map((e) => e.id);
beforeEach(() => {
  n = 0;
});

describe('splitHave', () => {
  test('what isn’t in the routine is also open, newest first; Want, Empties and archived stay out', () => {
    const a = entry();
    const b = entry({ openedOn: '2026-12-20' });
    const c = entry();
    const out = [entry({ ownershipStatus: 'wishlist' }), entry({ ownershipStatus: 'finished' }), entry({ archivedAt: '2026-12-01T00:00:00Z' })];
    const { alsoOpen, spares } = splitHave([a, b, c, ...out], new Set([c.id]));
    expect(ids(alsoOpen)).toEqual([b.id, a.id]);
    expect(spares).toEqual([]);
  });

  test('a second one that isn’t open is a spare, whether the first is in the routine or just open', () => {
    const inRoutine = entry({ catalogueVariantId: 'x' });
    const spare = entry({ catalogueVariantId: 'x' });
    const open = entry({ catalogueVariantId: 'y', openedOn: '2026-11-20' });
    const spare2 = entry({ catalogueVariantId: 'y' });
    const { alsoOpen, spares } = splitHave([inRoutine, spare, open, spare2], new Set([inRoutine.id]));
    expect(ids(alsoOpen)).toEqual([open.id]);
    expect(spares.flatMap((g) => ids(g.items)).sort()).toEqual([spare.id, spare2.id].sort());
  });

  test('two with no dates: the one you’ve had longer is the one in use', () => {
    const first = entry({ catalogueVariantId: 'x' });
    const second = entry({ catalogueVariantId: 'x' });
    const { alsoOpen, spares } = splitHave([second, first], none);
    expect(ids(alsoOpen)).toEqual([first.id]);
    expect(ids(spares[0]!.items)).toEqual([second.id]);
  });

  test('two that are both open stand as one, ×2', () => {
    const a = entry({ catalogueVariantId: 'x', openedOn: '2026-11-01' });
    const b = entry({ catalogueVariantId: 'x', openedOn: '2026-12-01' });
    expect(splitHave([a, b], none)).toEqual({ alsoOpen: [b], spares: [], times: new Map([[b.id, 2]]) });
    // The one in your routine stands for both.
    expect(splitHave([a, b], new Set([a.id]))).toEqual({ alsoOpen: [], spares: [], times: new Map([[a.id, 2]]) });
  });

  test('another shade isn’t a spare', () => {
    const rose = entry({ catalogueVariantId: null, name: 'Blush', variant: 'Rose' });
    const joy = entry({ catalogueVariantId: null, name: 'Blush', variant: 'Joy' });
    expect(splitHave([rose, joy], none).spares).toEqual([]);
  });

  test('marked not opened, it’s a spare even with no other one; with an opening date it isn’t', () => {
    const waiting = entry({ usageStatus: 'unopened' });
    const opened = entry({ usageStatus: 'unopened', openedOn: '2026-12-01' });
    const { alsoOpen, spares } = splitHave([waiting, opened], none);
    expect(ids(alsoOpen)).toEqual([opened.id]);
    expect(spares.map((g) => ids(g.items))).toEqual([[waiting.id]]);
  });

  test('several spares of one product are one group, the first to expire first', () => {
    const open = entry({ catalogueVariantId: 'x', openedOn: '2026-11-01' });
    const undated = entry({ catalogueVariantId: 'x' });
    const late = entry({ catalogueVariantId: 'x', packExpiresOn: '2028-03-31' });
    const soon = entry({ catalogueVariantId: 'x', packExpiresOn: '2027-03-31' });
    const { spares } = splitHave([open, undated, late, soon], none);
    expect(spares.map((g) => ids(g.items))).toEqual([[soon.id, late.id, undated.id]]);
    expect(spareCount(spares)).toBe(3);
  });

  test('opening a spare moves it to Also open, and Undo makes it a spare again', () => {
    const first = entry({ catalogueVariantId: 'x' });
    const spare = entry({ catalogueVariantId: 'x' });
    const patch = openSparePatch(new Date(2026, 11, 26));
    expect(patch).toEqual({ usage_status: 'using', opened_on: '2026-12-26' });
    const opened = { ...spare, usageStatus: patch.usage_status ?? null, openedOn: patch.opened_on ?? null };
    // The routine keeps the first one, so both are in use.
    expect(splitHave([first, opened], new Set([first.id])).spares).toEqual([]);
    expect(closeSparePatch(spare)).toEqual({ usage_status: null, opened_on: null });
  });
});

test('spareLine: the pack date, else when you got it', () => {
  const now = new Date(2026, 11, 26, 12);
  expect(spareLine(entry({ packExpiresOn: '2028-03-31' }), now)).toBe('Pack date Mar 2028');
  expect(spareLine(entry({ createdAt: now.toISOString() }), now)).toBe('Added today');
  expect(spareLine(entry({ createdAt: new Date(2026, 11, 1, 12).toISOString() }), now)).toBe('Added 1 Dec 2026');
});

describe('menuActsOn', () => {
  test('from Empties or Want it’s the one you have now, open before spare', () => {
    const empty = entry({ ownershipStatus: 'finished' });
    const wish = entry({ ownershipStatus: 'wishlist' });
    const open = entry();
    const spare = entry({ usageStatus: 'unopened' });
    expect(menuActsOn({ open: [open], spares: [spare] }, empty)).toBe(open);
    expect(menuActsOn({ open: [], spares: [spare] }, empty)).toBe(spare);
    expect(menuActsOn({ open: [open], spares: [] }, wish)).toBe(open);
  });

  test('else the one the page is on: one you have, the only one, or an archived one', () => {
    const open = entry();
    const spare = entry({ usageStatus: 'unopened' });
    const empty = entry({ ownershipStatus: 'finished' });
    const archived = entry({ ownershipStatus: 'finished', archivedAt: '2026-12-01T00:00:00Z' });
    expect(menuActsOn({ open: [open], spares: [spare] }, spare)).toBe(spare);
    expect(menuActsOn({ open: [], spares: [] }, empty)).toBe(empty);
    expect(menuActsOn({ open: [open], spares: [] }, archived)).toBe(archived);
  });
});

describe('outOfHaveRemoves: one row in the menu for both', () => {
  const placed = (over: Partial<Had> & { timesUsedUp?: number } = {}) => ({ ...entry({ catalogueVariantId: 'x', ...over }), onList: false, timesUsedUp: over.timesUsedUp ?? 0 });
  test('only with another of the same, and nothing used up before', () => {
    const mine = placed();
    const other = placed();
    expect(outOfHaveRemoves(mine, [mine, other])).toBe(true);
    expect(outOfHaveRemoves(mine, [mine])).toBe(false);
    const used = placed({ timesUsedUp: 1 });
    expect(outOfHaveRemoves(used, [used, other])).toBe(false);
    const want = placed({ ownershipStatus: 'wishlist' });
    expect(outOfHaveRemoves(want, [want, other])).toBe(false);
  });
});
