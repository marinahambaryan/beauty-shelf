import { lentReminder, matchesQuery, productTitle, remindsAhead, sortLibrary, statusPatch, toWantPatch } from '../library';

describe('statusPatch', () => {
  it('clears usage state when leaving Owned', () => {
    expect(statusPatch('finished', { ownership_status: 'owned', usage_status: 'using' })).toEqual({
      ownership_status: 'finished',
      usage_status: null,
    });
    expect(statusPatch('wishlist', { ownership_status: 'owned', usage_status: 'paused' }).usage_status).toBeNull();
  });

  it('keeps the current usage state when staying Owned', () => {
    expect(statusPatch('owned', { ownership_status: 'owned', usage_status: 'paused' }).usage_status).toBe('paused');
  });

  it('starts with no usage state when becoming Owned unless one is requested', () => {
    expect(statusPatch('owned', { ownership_status: 'wishlist', usage_status: null }).usage_status).toBeNull();
    expect(statusPatch('owned', { ownership_status: 'finished', usage_status: null }, 'unopened').usage_status).toBe(
      'unopened',
    );
  });

  it('never includes notes, rating or repurchase intent', () => {
    const patch = statusPatch('finished', { ownership_status: 'owned', usage_status: 'using' });
    expect(Object.keys(patch).sort()).toEqual(['ownership_status', 'usage_status']);
  });
});

describe('productTitle', () => {
  it('drops empty variant labels (default variants)', () => {
    expect(productTitle({ brand: ' Dewlight ', name: 'Serum', variant: '  ' })).toEqual({
      brand: 'Dewlight',
      name: 'Serum',
      variant: null,
    });
  });
});

describe('sortLibrary', () => {
  const rows = [
    { name: 'b', brand: 'Z', rating: null, updatedAt: '2026-01-02' },
    { name: 'a', brand: 'Y', rating: 5, updatedAt: '2026-01-01' },
    { name: 'c', brand: 'X', rating: 3, updatedAt: '2026-01-03' },
  ];
  it('sorts by recency, name, brand and rating without mutating input', () => {
    expect(sortLibrary(rows, 'recent').map((r) => r.name)).toEqual(['c', 'b', 'a']);
    expect(sortLibrary(rows, 'name').map((r) => r.name)).toEqual(['a', 'b', 'c']);
    expect(sortLibrary(rows, 'brand').map((r) => r.brand)).toEqual(['X', 'Y', 'Z']);
    expect(sortLibrary(rows, 'rating').map((r) => r.name)).toEqual(['a', 'c', 'b']);
    expect(rows[0]?.name).toBe('b');
  });
});

describe('matchesQuery', () => {
  const item = { brand: 'Atelier Rosé', name: 'Satin Lip Colour', variant: 'Cinema Red' };
  it('matches every term across brand, name and shade, ignoring case and accents', () => {
    expect(matchesQuery(item, 'rose cinema')).toBe(true);
    expect(matchesQuery(item, 'ROSÉ satin')).toBe(true);
    expect(matchesQuery(item, 'rose mascara')).toBe(false);
    expect(matchesQuery(item, '   ')).toBe(true);
  });
  it('handles non-Latin input', () => {
    expect(matchesQuery({ brand: 'ブランド', name: 'リップ' }, 'リップ')).toBe(true);
  });
});

describe('archivePatch / restorePatch (D37)', () => {
  const { archivePatch, restorePatch } = jest.requireActual('../library') as typeof import('../library');
  const now = new Date('2026-11-15T10:00:00Z');
  it('archives with an optional reason; lent keeps who has it, others drop it', () => {
    expect(archivePatch(null, {}, now)).toEqual({ archived_at: now.toISOString(), archive_reason: null, archive_note: null, lent_to: null, remind_on: null });
    expect(archivePatch('lent', { lentTo: ' Ani ', remindOn: '2026-12-15', note: '  too dark ' }, now)).toMatchObject({
      archive_reason: 'lent',
      lent_to: 'Ani',
      remind_on: '2026-12-15',
      archive_note: 'too dark',
    });
    expect(archivePatch('expired', { lentTo: 'Ani' }, now)).toMatchObject({ lent_to: null, remind_on: null });
    expect(archivePatch('other', { note: 'x'.repeat(200) }, now).archive_note).toHaveLength(140);
  });
  it('restores, optionally into another tab', () => {
    expect(restorePatch()).toEqual({ archived_at: null, archive_reason: null, archive_note: null, lent_to: null, remind_on: null });
    expect(restorePatch('wishlist')).toMatchObject({ ownership_status: 'wishlist', usage_status: null });
    expect(restorePatch('owned')).toMatchObject({ ownership_status: 'owned' });
    expect(restorePatch('owned')).not.toHaveProperty('usage_status');
  });
});

describe('a reminder about something lent', () => {
  const now = new Date(2026, 11, 25);
  it('is ahead only before its day', () => {
    expect(remindsAhead('2026-12-26', now)).toBe(true);
    expect(remindsAhead('2026-12-25', now)).toBe(false);
    expect(remindsAhead(null, now)).toBe(false);
  });
  it('keeps a date to come, and starts a new month once it has come', () => {
    expect(lentReminder('2027-01-02', true, '2027-01-24', now)).toBe('2027-01-02');
    expect(lentReminder('2027-01-02', false, '2027-01-24', now)).toBeNull();
    expect(lentReminder('2026-12-01', true, '2027-01-24', now)).toBe('2027-01-24');
    expect(lentReminder('2026-12-01', false, '2027-01-24', now)).toBe('2026-12-01');
    expect(lentReminder(null, true, '2027-01-24', now)).toBe('2027-01-24');
  });
});

test('moved to Want because you never had it: no opening or pack date waits for the next one (D125)', () => {
  expect(toWantPatch).toEqual({ ownership_status: 'wishlist', opened_on: null, pack_expires_on: null });
});
