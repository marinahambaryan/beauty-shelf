import { extrasPatch, NO_EXTRAS, productLinkSchema } from '@/domain/add-extras';

const now = new Date(2026, 10, 20, 15, 0);

describe('extrasPatch', () => {
  it('asks nothing extra by default', () => {
    expect(extrasPatch('owned', NO_EXTRAS, now)).toEqual({ patch: {}, errors: {} });
    expect(extrasPatch('wishlist', { ...NO_EXTRAS, rating: 4 }, now).patch).toEqual({});
  });

  it('Have: the opening date and how long it lasts', () => {
    expect(extrasPatch('owned', { ...NO_EXTRAS, opened: 'today', lastsMonths: 12 }, now).patch).toEqual({ opened_on: '2026-11-20', lasts_months: 12 });
    expect(extrasPatch('owned', { ...NO_EXTRAS, opened: 'date', openedOn: '2026-09-02' }, now).patch).toEqual({ opened_on: '2026-09-02' });
    expect(extrasPatch('owned', { ...NO_EXTRAS, opened: 'date', openedOn: '' }, now).errors.openedOn).toBe('Enter the date you opened it.');
    expect(extrasPatch('owned', { ...NO_EXTRAS, opened: 'date', openedOn: '2/9/26' }, now).errors.openedOn).toBe('Use a date like 2026-10-28.');
    // How long it lasts and the pack date are kept even before it's opened (D50).
    expect(extrasPatch('owned', { ...NO_EXTRAS, lastsMonths: 12, packOn: '2028-05-31' }, now).patch).toEqual({ lasts_months: 12, pack_expires_on: '2028-05-31' });
    expect(extrasPatch('wishlist', { ...NO_EXTRAS, lastsMonths: 12, packOn: '2028-05-31' }, now).patch).toEqual({});
  });

  it('Used up: when, buy again and the rating; Have answers are dropped', () => {
    const x = { ...NO_EXTRAS, opened: 'today' as const, usedUp: 'week' as const, again: 'yes' as const, rating: 4 };
    expect(extrasPatch('finished', x, now).patch).toEqual({ finished_at: '2026-11-13', repurchase_intent: 'yes', on_list: true, rating: 4 });
    expect(extrasPatch('finished', { ...NO_EXTRAS, again: 'no' }, now).patch).toEqual({ repurchase_intent: 'no' });
    expect(extrasPatch('finished', NO_EXTRAS, now).patch).toEqual({});
    expect(extrasPatch('finished', { ...NO_EXTRAS, usedUp: 'date', finishedOn: '2026-12-01' }, now).errors.finishedOn).toBe('That date hasn’t happened yet.');
  });
});

describe('productLinkSchema', () => {
  it('accepts a link, adds https:// when missing, and allows blank', () => {
    expect(productLinkSchema.parse('  ')).toBeNull();
    expect(productLinkSchema.parse('sephora.com/p/serum-123')).toBe('https://sephora.com/p/serum-123');
    expect(productLinkSchema.parse('https://www.yesstyle.com/en/item')).toBe('https://www.yesstyle.com/en/item');
    expect(productLinkSchema.safeParse('not a link').success).toBe(false);
  });
});
