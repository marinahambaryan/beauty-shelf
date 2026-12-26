import { describeEvent, diaryGroups, eventParts, eventVerb, type DiaryProduct, type ProductEvent, whenLabel } from '@/domain/events';

describe('describeEvent', () => {
  test('speaks in Want / Have / Used up', () => {
    expect(describeEvent({ type: 'added', from: null, to: 'owned' }, 'Serum C')).toBe('Added Serum C to Have');
    expect(describeEvent({ type: 'status_changed', from: 'wishlist', to: 'owned' }, 'Rose Balm')).toBe(
      'Moved Rose Balm from Want to Have',
    );
    expect(describeEvent({ type: 'finished', from: 'owned', to: 'finished' }, 'Night Oil')).toBe('Used up Night Oil');
    expect(describeEvent({ type: 'repurchased', from: 'finished', to: 'owned' }, 'Night Oil')).toBe('Bought Night Oil again');
    expect(describeEvent({ type: 'purchased', from: null, to: 'owned' }, 'Lip Oil')).toBe('Bought Lip Oil');
  });
});

describe('whenLabel', () => {
  const now = new Date(2026, 10, 11, 21, 0);
  test('today, yesterday, days ago, then a date', () => {
    expect(whenLabel(new Date(2026, 10, 11, 8, 0).toISOString(), now)).toBe('today');
    expect(whenLabel(new Date(2026, 10, 10, 23, 0).toISOString(), now)).toBe('yesterday');
    expect(whenLabel(new Date(2026, 10, 8, 12, 0).toISOString(), now)).toBe('3 days ago');
    expect(whenLabel(new Date(2026, 10, 1, 12, 0).toISOString(), now)).toBe('1 Nov');
    expect(whenLabel(new Date(2025, 11, 2, 12, 0).toISOString(), now)).toBe('2 Dec 2025');
  });
});

describe('eventParts', () => {
  it('splits the line around the product name', () => {
    expect(eventParts({ type: 'status_changed', from: 'wishlist', to: 'owned' }, 'Rose Balm')).toEqual({
      before: 'Moved ',
      product: 'Rose Balm',
      after: ' from Want to Have',
    });
    expect(eventParts({ type: 'opened', from: null, to: null }, 'Serum C')).toEqual({ before: 'Opened ', product: 'Serum C', after: '' });
  });
});

describe('diaryGroups', () => {
  const now = new Date(2026, 10, 12, 20, 0); // Thu 12 Nov 2026
  const ev = (id: string, item: string, at: Date, type: ProductEvent['type'] = 'opened'): ProductEvent => ({
    id,
    libraryItemId: item,
    type,
    from: null,
    to: type === 'added' ? 'owned' : null,
    at: at.toISOString(),
  });
  const names = new Map([
    ['a', 'Serum C'],
    ['b', 'Rose Balm'],
  ]);

  it('groups newest first, month by month', () => {
    const groups = diaryGroups(
      [
        ev('1', 'a', new Date(2026, 9, 1, 12, 0), 'added'),
        ev('2', 'b', new Date(2026, 10, 12, 9, 5)),
        ev('3', 'a', new Date(2026, 10, 9, 10, 0)),
        ev('4', 'b', new Date(2026, 10, 11, 21, 2)),
        ev('5', 'a', new Date(2025, 11, 12, 9, 40)),
      ],
      names,
      now,
    );
    expect(groups.map((g) => [g.key, g.title])).toEqual([
      ['2026-11', 'November'],
      ['2026-10', 'October'],
      ['2025-12', 'December 2025'],
    ]);
    expect(groups[0]?.entries.map((e) => [e.id, e.time])).toEqual([
      ['2', 'Today'],
      ['4', 'Yesterday'],
      ['3', '9 Nov'],
    ]);
    expect(groups[0]?.entries.map((e) => e.label)).toEqual(['Opened Rose Balm, today', 'Opened Rose Balm, yesterday', 'Opened Serum C, 3 days ago']);
    expect(groups[1]?.entries[0]).toMatchObject({ before: 'Added ', product: 'Serum C', after: ' to Have', time: '1 Oct' });
  });

  it('says how long a used-up one lasted', () => {
    const [group] = diaryGroups([ev('u', 'a', new Date(2026, 10, 12, 9, 0), 'finished')], names, now, new Map([['u', '11 weeks']]));
    expect(group?.entries[0]).toMatchObject({ verb: 'Used up after 11 weeks', label: 'Used up Serum C after 11 weeks, today' });
  });

  it('leaves out products no longer in the library', () => {
    const groups = diaryGroups([ev('1', 'gone', new Date(2026, 10, 12, 9, 0)), ev('2', 'b', new Date(2026, 9, 1, 9, 0))], names, now);
    expect(groups.map((g) => g.key)).toEqual(['2026-10']);
    expect(diaryGroups([], names, now)).toEqual([]);
  });
});

describe('archive lines (D37)', () => {
  it('says why it was archived, or who has it', () => {
    expect(describeEvent({ type: 'archived', from: null, to: 'owned', reason: 'expired' }, 'Serum C')).toBe('Archived Serum C · expired');
    expect(describeEvent({ type: 'archived', from: null, to: 'owned', reason: null }, 'Serum C')).toBe('Archived Serum C');
    expect(describeEvent({ type: 'archived', from: null, to: 'owned', reason: 'lent', lentTo: 'Ani' }, 'Cushion 21')).toBe('Lent Cushion 21 to Ani');
    expect(describeEvent({ type: 'restored', from: null, to: 'owned' }, 'Cushion 21')).toBe('Brought back Cushion 21');
  });
});

describe('archiveLine', () => {
  const { archiveLine } = jest.requireActual('../archive') as typeof import('../archive');
  const now = new Date(2026, 10, 15, 12, 0);
  it('reads like a person', () => {
    expect(archiveLine({ archiveReason: 'expired', archivedAt: new Date(2026, 10, 15, 9).toISOString(), archiveNote: 'barely used it', lentTo: null }, now)).toBe(
      'Expired · archived today · “barely used it”',
    );
    expect(archiveLine({ archiveReason: 'lent', archivedAt: new Date(2026, 10, 3, 9).toISOString(), archiveNote: null, lentTo: 'Ani' }, now)).toBe('Lent to Ani · 3 Nov');
    expect(archiveLine({ archiveReason: null, archivedAt: new Date(2026, 10, 14, 9).toISOString(), archiveNote: null, lentTo: null }, now)).toBe('Archived · yesterday');
  });
});

describe('catalogued line (D38)', () => {
  it('reads naturally', () => {
    expect(describeEvent({ type: 'catalogued', from: null, to: 'owned' }, 'Dew Drops Toner')).toBe('Dew Drops Toner is now public');
  });
});

describe('eventVerb', () => {
  const base = { from: null, to: null } as const;
  it('says what happened in a few words', () => {
    expect(eventVerb({ ...base, type: 'added', to: 'owned' })).toBe('Added to Have');
    expect(eventVerb({ ...base, type: 'status_changed', from: 'wishlist', to: 'owned' })).toBe('Now in Have');
    expect(eventVerb({ ...base, type: 'archived', reason: 'lent', lentTo: 'Ana' })).toBe('Lent to Ana');
    expect(eventVerb({ ...base, type: 'archived', reason: 'expired' })).toBe('Archived · expired');
    expect(eventVerb({ ...base, type: 'catalogued' })).toBe('Now public');
  });
});

describe('diary rows', () => {
  const now = new Date(2026, 10, 12, 20, 0);
  const ev = (id: string, item: string, at: Date, type: ProductEvent['type'] = 'added'): ProductEvent => ({
    id,
    libraryItemId: item,
    type,
    from: null,
    to: type === 'added' ? 'owned' : null,
    at: at.toISOString(),
  });
  const products = new Map<string, string | DiaryProduct>([
    ['a', { name: 'Purito Mighty Bamboo Panthenol Cream (80 ml)', imageUrl: 'https://x/a.jpg', category: 'skincare' as const }],
    ['b', { name: 'Relief Sun SPF 50+', category: 'skincare' as const }],
    ['c', 'Lip Sleeping Mask'],
  ]);

  it('folds the same thing done on the same day into one row', () => {
    const [today] = diaryGroups(
      [
        ev('1', 'a', new Date(2026, 10, 12, 9, 5)),
        ev('2', 'b', new Date(2026, 10, 12, 9, 4)),
        ev('3', 'c', new Date(2026, 10, 12, 9, 3)),
        ev('4', 'a', new Date(2026, 10, 12, 9, 12), 'opened'),
      ],
      products,
      now,
    );
    expect(today?.rows.map((r) => r.kind)).toEqual(['one', 'many']);
    const many = today?.rows[1];
    expect(many?.kind === 'many' && many.entries.map((e) => e.short)).toEqual(['Purito Mighty Bamboo Panthenol Cream', 'Relief Sun', 'Lip Sleeping Mask']);
    expect(many?.kind === 'many' && many.label).toBe('Added to Have, 3 products: Purito Mighty Bamboo Panthenol Cream, Relief Sun, Lip Sleeping Mask, Today');
    expect(today?.entries[1]).toMatchObject({ verb: 'Added to Have', imageUrl: 'https://x/a.jpg', category: 'skincare' });
    expect(today?.entries[3]).toMatchObject({ imageUrl: null, category: 'other' });
  });

  it('counts a product once when its date was taken off and put back', () => {
    const opened = (id: string, item: string, minute: number) => ev(id, item, new Date(2026, 10, 12, 9, minute), 'opened');
    const [alone] = diaryGroups([opened('2', 'a', 5), opened('1', 'a', 4)], products, now);
    expect(alone?.rows).toMatchObject([{ kind: 'one', entry: { id: '2' } }]);
    const [mixed] = diaryGroups([opened('3', 'a', 6), opened('2', 'b', 5), opened('1', 'a', 4)], products, now);
    expect(mixed?.rows).toMatchObject([{ kind: 'many', entries: [{ id: '3' }, { id: '2' }] }]);
  });

  it('keeps different days and different actions apart', () => {
    const groups = diaryGroups(
      [ev('1', 'a', new Date(2026, 10, 10, 9, 0)), ev('2', 'b', new Date(2026, 10, 9, 9, 0)), ev('3', 'c', new Date(2026, 10, 9, 8, 0), 'opened')],
      products,
      now,
    );
    expect(groups[0]?.rows.map((r) => r.kind)).toEqual(['one', 'one', 'one']);
  });
});

test('the Diary says which shade when there are two of one product', () => {
  const event: ProductEvent = { id: 'e', libraryItemId: 'a', type: 'opened', from: null, to: null, at: '2026-11-11T09:00:00' } as ProductEvent;
  const [group] = diaryGroups([event], new Map([['a', { name: 'Tinted Balm for Dry Lips', shade: ', Hope' }]]), new Date(2026, 10, 11, 21));
  expect(group?.entries[0]?.short).toBe('Tinted Balm, Hope');
  expect(group?.entries[0]?.label).toMatch(/^Opened Tinted Balm for Dry Lips, Hope, today/);
});
