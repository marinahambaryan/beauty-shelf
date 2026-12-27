import { answeredMessage, attentionCards, hiddenMessage, shortName, takeBackPatch, twiceCardIds, type AttentionEntry } from '../attention';
import type { ProductEvent } from '../events';

const now = new Date(2026, 10, 11, 21, 0);
const entry = (over: Partial<AttentionEntry>): AttentionEntry => ({
  id: 'x',
  name: 'Cloud Cream',
  version: 1,
  ownershipStatus: 'owned',
  usageStatus: null,
  repurchaseIntent: null,
  finishedAt: null,
  openedOn: null,
  lastsMonths: null,
  ...over,
});
const none = new Set<string>();

describe('attentionCards', () => {
  test('expiring within a month, most urgent first', () => {
    const cards = attentionCards(
      [
        entry({ id: 'a', name: 'Cloud Cream', openedOn: '2025-12-02', lastsMonths: 12 }), // 21 days
        entry({ id: 'b', name: 'Serum C', openedOn: '2026-05-15', lastsMonths: 6 }), // 4 days
        entry({ id: 'c', name: 'Toner', openedOn: '2026-11-01', lastsMonths: 12 }), // a year away
      ],
      [],
      none,
      now,
    );
    expect(cards.map((c) => c.itemId)).toEqual(['b', 'a']);
    expect(cards[0]?.title).toBe('Serum C expires soon');
    expect(cards[0]?.short).toBe('4 days');
    expect(cards[1]?.short).toBe('3 wks');
    expect(cards[0]?.body).toBe('Best before 15 Nov 2026 · 4 days left');
    expect(cards[0]?.action.patch).toEqual({ ownership_status: 'finished', usage_status: null, finished_at: '2026-11-11' });
  });

  test('with two shades of one product, says which; with one, leaves the shade out', () => {
    const blush = { name: 'Soft Pinch Liquid Blush', brand: 'Rare Beauty', usageStatus: 'using' as const };
    const hope = entry({ ...blush, id: 'a', variant: 'Hope' });
    const other = entry({ ...blush, id: 'b', variant: 'Grateful', openedOn: '2026-11-01', lastsMonths: 12 });
    const [two] = attentionCards([hope, other], [], none, now);
    expect(two?.name).toBe('Soft Pinch Liquid Blush, Hope');
    expect(two?.title).toBe('When did you open Soft Pinch Liquid Blush, Hope?');
    expect(attentionCards([hope], [], none, now)[0]?.name).toBe('Soft Pinch Liquid Blush');
    expect(attentionCards([hope, { ...other, archivedAt: '2026-11-02T10:00:00Z' }], [], none, now)[0]?.name).toBe('Soft Pinch Liquid Blush');
  });

  test('Later before the date does not hide the card once it is past its date', () => {
    const cream = entry({ openedOn: '2026-05-15', lastsMonths: 6 });
    const soon = attentionCards([cream], [], none, now)[0]!;
    expect(attentionCards([cream], [], new Set([soon.id]), now)).toEqual([]);
    const past = attentionCards([cream], [], new Set([soon.id]), new Date(2026, 10, 18))[0];
    expect(past?.headline).toBe('Past its date');
    expect(past?.id).toBe('expires:x:2026-11-15');
  });

  test('says when something has already expired', () => {
    const [card] = attentionCards([entry({ openedOn: '2026-05-01', lastsMonths: 6 })], [], none, now);
    expect(card?.title).toBe('Cloud Cream is past its date');
  });

  test('buy it again: used up in the last month, and you said yes', () => {
    const cards = attentionCards(
      [
        entry({ id: 'a', name: 'Night Oil', ownershipStatus: 'finished', repurchaseIntent: 'yes', finishedAt: '2026-11-10' }),
        entry({ id: 'b', ownershipStatus: 'finished', repurchaseIntent: 'no', finishedAt: '2026-11-10' }),
        entry({ id: 'c', ownershipStatus: 'finished', repurchaseIntent: 'yes', finishedAt: '2026-08-01' }),
        // Already on your list (D42): nothing to ask.
        entry({ id: 'd', ownershipStatus: 'finished', repurchaseIntent: 'yes', finishedAt: '2026-11-10', onList: true }),
      ],
      [],
      none,
      now,
    );
    expect(cards.map((c) => c.itemId)).toEqual(['a']);
    expect(cards[0]?.action).toEqual({ label: 'Add to Want', patch: { on_list: true } });
  });

  test('never asks when a tool was opened', () => {
    const brush = entry({ name: 'The Original', usageStatus: 'using', category: 'tools' });
    expect(attentionCards([brush], [], none, now)).toEqual([]);
    expect(attentionCards([{ ...brush, category: 'skincare' }], [], none, now)).toHaveLength(1);
  });

  test('asks for an opening date when you are using it or just bought it', () => {
    const bought: ProductEvent = {
      id: 'e', libraryItemId: 'b', type: 'status_changed', from: 'wishlist', to: 'owned', at: new Date(2026, 10, 9).toISOString(),
    };
    const cards = attentionCards(
      [entry({ id: 'a', name: 'Serum C', usageStatus: 'using' }), entry({ id: 'b', name: 'Rose Balm' }), entry({ id: 'c' })],
      [bought],
      none,
      now,
    );
    expect(cards.map((c) => c.title)).toEqual(['When did you open Serum C?', 'Rose Balm is here — opened it yet?']);
    expect(cards[0]?.action.patch).toEqual({ opened_on: '2026-11-11' });
  });

  test('the date alone promises no reminder: it needs how long the product lasts too', () => {
    const body = (over: Partial<AttentionEntry>) => attentionCards([entry({ usageStatus: 'using', ...over })], [], none, now)[0]?.body;
    expect(body({ lastsMonths: 6 })).toBe('Add the date to get a reminder before it expires.');
    expect(body({})).toBe('For a reminder before it expires, add how long it lasts too, on its page.');
  });

  test('dismissed cards stay away, and at most three show', () => {
    const many = ['a', 'b', 'c', 'd'].map((id) => entry({ id, usageStatus: 'using' }));
    expect(attentionCards(many, [], none, now)).toHaveLength(3);
    expect(attentionCards(many, [], new Set(['openIt:a', 'openIt:b']), now).map((c) => c.itemId)).toEqual(['c', 'd']);
  });

  test('Want items never need attention', () => {
    expect(attentionCards([entry({ ownershipStatus: 'wishlist', usageStatus: null, openedOn: '2025-01-01', lastsMonths: 3 })], [], none, now)).toEqual([]);
  });
});

describe('tagFor', () => {
  test('fits on a tag', () => {
    const { tagFor } = jest.requireActual('../attention') as typeof import('../attention');
    expect([tagFor(-3), tagFor(0), tagFor(1), tagFor(9), tagFor(21)]).toEqual(['expired', 'today', '1 day', '9 days', '3 wks']);
  });
});

describe('archived products (D37)', () => {
  const now = new Date(2026, 10, 15, 12, 0);
  const none = new Set<string>();
  it('an expired product offers Toss it, which archives it as expired', () => {
    const [card] = attentionCards([entry({ id: 'x', name: 'Serum C', openedOn: '2025-09-02', lastsMonths: 14 })], [], none, now);
    expect(card).toMatchObject({ kicker: 'EXPIRED', title: 'Serum C is past its date', laterLabel: 'Still using it' });
    expect(card?.action.label).toBe('Toss it');
    expect(card?.action.patch).toMatchObject({ archive_reason: 'expired', lent_to: null });
    expect(card?.action.patch.archived_at).toBeTruthy();
  });
  it('archived products get no reminders', () => {
    expect(
      attentionCards(
        [entry({ openedOn: '2025-09-02', lastsMonths: 14, archivedAt: '2026-11-10T10:00:00Z', archiveReason: 'expired' })],
        [],
        none,
        now,
      ),
    ).toEqual([]);
  });
  it('a lent product comes back as a reminder on its date', () => {
    const lentOne = entry({
      id: 'l',
      name: 'Cushion 21',
      archivedAt: '2026-10-14T10:00:00Z',
      archiveReason: 'lent',
      lentTo: 'Ani',
      remindOn: '2026-11-13',
    });
    const [card] = attentionCards([lentOne], [], none, now);
    expect(card).toMatchObject({ kind: 'lent', title: 'Ani has your Cushion 21', kicker: 'LENT · A MONTH AGO' });
    expect(card?.action).toMatchObject({ label: 'Got it back', patch: { archived_at: null, ownership_status: 'owned' } });
    expect(card?.second).toMatchObject({ label: 'They can keep it', patch: { archive_reason: 'gave_away' } });
    expect(attentionCards([{ ...lentOne, remindOn: '2026-12-01' }], [], none, now)).toEqual([]);
  });
});

describe('now in the catalogue (D38)', () => {
  const now = new Date(2026, 10, 15, 12, 0);
  it('says so for two weeks after approval', () => {
    const ev = (at: Date) => [{ id: 'e1', libraryItemId: 'p', type: 'catalogued' as const, from: null, to: 'owned' as const, at: at.toISOString() }];
    const mine = entry({ id: 'p', name: 'Dew Drops Toner' });
    const [card] = attentionCards([mine], ev(new Date(2026, 10, 14)), new Set(), now);
    expect(card).toMatchObject({ kind: 'catalogued', title: 'Dew Drops Toner is now public', action: { label: 'See it', open: true } });
    expect(attentionCards([mine], ev(new Date(2026, 9, 20)), new Set(), now)).toEqual([]);
  });
});

describe('the short card (picture, headline, short name)', () => {
  test('headlines say what is happening in a few words', () => {
    const cards = attentionCards(
      [
        entry({ id: 'a', name: 'Cloud Cream', openedOn: '2025-12-02', lastsMonths: 12, imageUrl: 'https://x.test/a.jpg', category: 'skincare' }),
        entry({ id: 'b', name: 'Serum C', usageStatus: 'using' }),
        entry({ id: 'c', name: 'Night Oil', ownershipStatus: 'finished', repurchaseIntent: 'yes', finishedAt: '2026-11-05' }),
      ],
      [],
      none,
      now,
    );
    expect(cards.map((c) => c.headline)).toEqual(['Expires in 3 weeks', 'Used up. Buy again?', 'Opened yet?']);
    expect(cards[0]).toMatchObject({ name: 'Cloud Cream', imageUrl: 'https://x.test/a.jpg', category: 'skincare' });
    expect(cards[1]).toMatchObject({ imageUrl: null, category: 'other' });
  });

  test('past its date and lent', () => {
    expect(attentionCards([entry({ openedOn: '2026-05-01', lastsMonths: 6 })], [], none, now)[0]?.headline).toBe('Past its date');
    const lent = entry({ archivedAt: '2026-10-01T10:00:00Z', archiveReason: 'lent', lentTo: 'Ana', remindOn: '2026-11-01' });
    expect(attentionCards([lent], [], none, now)[0]?.headline).toBe('Still with Ana');
  });
});

describe('shortName', () => {
  test.each([
    ['Hyaluron-Filler Day Cream SPF 15 for Dry Skin', 'Hyaluron-Filler Day Cream'],
    ['Photoderm Spot-Age SPF 50+', 'Photoderm Spot-Age'],
    ['Bare With Me Concealer Serum (03 Vanilla)', 'Bare With Me Concealer Serum'],
    ['Huile Prodigieuse – Multi-Purpose Dry Oil', 'Huile Prodigieuse'],
    ['Mighty Bamboo Panthenol Cream', 'Mighty Bamboo Panthenol Cream'],
    ['Caffeine Solution 5% + EGCG', 'Caffeine Solution 5% + EGCG'],
    ['SPF 50', 'SPF 50'],
  ])('%s → %s', (name, short) => {
    expect(shortName(name)).toBe(short);
  });
});

describe('two of the same (D84)', () => {
  const base = { version: 1, usageStatus: null, repurchaseIntent: null, finishedAt: null, openedOn: null, lastsMonths: null };
  test('the same shade twice: keep the one in Have', () => {
    const cards = attentionCards(
      [
        { ...base, id: 'w', name: '1025 Dokdo Toner', typedName: 'toner', ownershipStatus: 'wishlist', catalogueVariantId: 'v1' },
        { ...base, id: 'h', name: '1025 Dokdo Toner', ownershipStatus: 'owned', catalogueVariantId: 'v1' },
        { ...base, id: 'o', name: 'Other', ownershipStatus: 'owned', catalogueVariantId: 'v2' },
      ],
      [],
      new Set(),
    );
    const twice = cards.find((c) => c.kind === 'twice');
    expect(twice?.itemId).toBe('h');
    expect(twice?.action.combine).toMatchObject({ dropId: 'w' });
    expect(twice?.action.combine?.loses).not.toContain('used-up count');
    expect(twice?.body).toContain('in Want as “toner”');
    expect(twice?.laterLabel).toBe('Keep both');
  });
  test('Make it one says when a used-up count goes with the other one', () => {
    const cards = attentionCards(
      [
        { ...base, id: 'h', name: 'X', ownershipStatus: 'owned', catalogueVariantId: 'v1' },
        { ...base, id: 'f', name: 'X', typedName: 'an x', ownershipStatus: 'finished', timesUsedUp: 2, catalogueVariantId: 'v1' },
      ],
      [],
      new Set(),
    );
    expect(cards.find((c) => c.kind === 'twice')?.action.combine?.loses).toContain('its used-up count (2 times)');
  });
  test('both in Have: keep the one you have had longer, with its dates and place', () => {
    const cards = attentionCards(
      [
        { ...base, id: 'new', name: 'X', typedName: 'an x', ownershipStatus: 'owned', catalogueVariantId: 'v1', createdAt: '2026-12-25' },
        { ...base, id: 'old', name: 'X', ownershipStatus: 'owned', catalogueVariantId: 'v1', createdAt: '2026-10-01' },
      ],
      [],
      new Set(),
    );
    expect(cards.find((c) => c.kind === 'twice')).toMatchObject({ itemId: 'old', action: { combine: { dropId: 'new' } } });
  });
  test('another one added on purpose is not asked about', () => {
    const entries: AttentionEntry[] = ['new', 'a', 'b'].map((id) => ({ ...base, id, name: 'X', typedName: 'an x', ownershipStatus: 'owned', catalogueVariantId: 'v1' }));
    expect(twiceCardIds(entries, 'new')).toHaveLength(2);
    const two = entries.slice(0, 2);
    expect(attentionCards(two, [], new Set()).some((c) => c.kind === 'twice')).toBe(true);
    expect(attentionCards(two, [], new Set(twiceCardIds(two, 'new'))).some((c) => c.kind === 'twice')).toBe(false);
    expect(twiceCardIds([{ id: 'new', catalogueVariantId: null }], 'new')).toEqual([]);
  });
  test('a spare is not asked about: only one typed in under another name may be the same bottle (D127)', () => {
    const two = [undefined, 'x!'].map((typedName, i): AttentionEntry => ({ ...base, id: `${i}`, name: 'X', typedName, ownershipStatus: 'owned', catalogueVariantId: 'v1' }));
    expect(attentionCards(two, [], new Set()).some((c) => c.kind === 'twice')).toBe(false);
  });
  test('archived or different shades are not two of the same', () => {
    const cards = attentionCards(
      [
        { ...base, id: 'a', name: 'X', ownershipStatus: 'owned', catalogueVariantId: 'v1' },
        { ...base, id: 'b', name: 'X', ownershipStatus: 'owned', catalogueVariantId: 'v1', archivedAt: '2026-11-01' },
        { ...base, id: 'c', name: 'X', ownershipStatus: 'owned', catalogueVariantId: 'v3' },
      ],
      [],
      new Set(),
    );
    expect(cards.some((c) => c.kind === 'twice')).toBe(false);
  });
});

describe('taking an answer back', () => {
  const lent = { ...entry({ id: 'l', archivedAt: '2026-10-01T10:00:00Z', archiveReason: 'lent', lentTo: 'Ani', remindOn: '2026-11-01' }), onList: false, archiveNote: 'blue bag' };
  const before = { ...lent, archivedAt: '2026-10-01T10:00:00Z', archiveReason: 'lent' as const, lentTo: 'Ani', remindOn: '2026-11-01' };
  const card = attentionCards([lent], [], new Set(), now)[0]!;

  test('a lent one goes back to being lent, whichever answer it was', () => {
    expect(answeredMessage(card, card.second!.patch)).toBe('Marked as given away');
    expect(takeBackPatch(before, card.second!.patch)).toEqual({ archive_reason: 'lent', lent_to: 'Ani', remind_on: '2026-11-01' });
    expect(answeredMessage(card, card.action.patch)).toBe('Back in Have');
    expect(takeBackPatch(before, card.action.patch)).toMatchObject({ archived_at: '2026-10-01T10:00:00Z', archive_reason: 'lent', archive_note: 'blue bag' });
  });
  test('a hidden card says so', () => {
    expect(hiddenMessage(card)).toBe('Reminder hidden');
  });
});
