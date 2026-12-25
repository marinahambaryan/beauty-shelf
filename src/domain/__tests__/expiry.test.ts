import { packDateOf, packLabel, packParts, packYears, usualLasts } from '@/domain/expiry';
import { expiresOn } from '@/domain/library';

describe('usualLasts', () => {
  it('reads the kind of product from its name, then its category', () => {
    expect(usualLasts('skincare', 'Mighty Bamboo Panthenol Cream')).toEqual({ months: 12, kind: 'creams' });
    expect(usualLasts('makeup', 'Lash Princess False Lash Effect Mascara')).toEqual({ months: 6, kind: 'mascara and liner' });
    expect(usualLasts('fragrance', 'Eau de Toilette')).toEqual({ months: 36, kind: 'perfume' });
    expect(usualLasts('skincare', 'Photoderm Spot-Age SPF 50+')).toEqual({ months: 12, kind: 'sunscreen' });
    expect(usualLasts('tools', 'Brush Set')).toBeNull();
  });
});

describe('the date on the pack', () => {
  it('is kept as the last day of its month', () => {
    expect(packDateOf(2028, 5)).toBe('2028-05-31');
    expect(packDateOf(2028, 2)).toBe('2028-02-29');
    expect(packParts('2028-05-31')).toEqual({ year: 2028, month: 5 });
    expect(packLabel('2028-05-31')).toBe('May 2028');
  });

  it('best before is the earlier of after-opening and the pack date', () => {
    expect(expiresOn('2026-11-20', 12, '2028-05-31')).toBe('2027-11-20');
    expect(expiresOn('2026-11-20', 36, '2028-05-31')).toBe('2028-05-31');
    // Not opened yet: the pack date still counts.
    expect(expiresOn(null, 12, '2028-05-31')).toBe('2028-05-31');
    expect(expiresOn(null, null, null)).toBeNull();
  });
});

describe('packYears', () => {
  const now = new Date(2026, 11, 25);
  it('goes five years back and ten ahead', () => {
    const years = packYears(null, now);
    expect([years[0], years.at(-1)]).toEqual([2021, 2036]);
  });
  it('always has the saved year, or the wheel would show another', () => {
    expect(packYears('2018-05-31', now)[0]).toBe(2018);
    expect(packYears('2040-05-31', now).at(-1)).toBe(2040);
  });
});
