import { brandTag, fullSize, pickForBrand, toRow, type ObfProduct } from '../../../supabase/functions/_shared/open-beauty-facts';

const p = (over: Partial<ObfProduct>): ObfProduct => ({
  code: '3337875597180',
  product_name: 'Effaclar Duo+',
  brands: 'La Roche-Posay, L’Oréal',
  quantity: '40ml',
  categories_tags: ['en:face-creams'],
  image_front_url: 'https://images.openbeautyfacts.org/images/products/333/787/559/7180/front_fr.12.400.jpg',
  lang: 'fr',
  images: { front_fr: { sizes: { full: { w: 900, h: 1600 } } } },
  unique_scans_n: 10,
  ...over,
});

describe('Open Beauty Facts import (D43)', () => {
  test('brand tags match theirs', () => {
    expect(brandTag('L’Oréal Paris')).toBe('l-oreal-paris');
    expect(brandTag("Kiehl's")).toBe('kiehl-s');
    expect(brandTag('Avène')).toBe('avene');
  });

  test('a usable product becomes a catalogue row with its source and full-size photo', () => {
    const row = toRow(p({}));
    expect(row).toMatchObject({
      brand: 'La Roche-Posay',
      name: 'Effaclar Duo+',
      category: 'skincare',
      size: '40 ml',
      sourceUrl: 'https://world.openbeautyfacts.org/product/3337875597180',
      needsReview: false,
    });
    expect(row?.fullImageUrl).toBe(fullSize(p({}).image_front_url!));
    expect(row?.fullImageUrl.endsWith('front_fr.12.full.jpg')).toBe(true);
  });

  test('the most specific category tag decides, then the name', () => {
    expect(toRow(p({ product_name: 'Le Mascara', categories_tags: ['en:hygiene', 'en:make-up', 'en:mascaras'] }))?.category).toBe('makeup');
    expect(toRow(p({ product_name: 'Elixir', categories_tags: ['en:hair-care', 'en:hair-oils'] }))?.category).toBe('haircare');
    expect(toRow(p({ product_name: 'Rose Hand Cream', categories_tags: ['en:non-food-products'] }))?.category).toBe('body');
    expect(toRow(p({ product_name: 'Mystery', categories_tags: [] }))?.category).toBe('other');
  });

  test('no photo, name or barcode: skipped; wide or small photos are flagged', () => {
    expect(toRow(p({ image_front_url: undefined }))).toBeNull();
    expect(toRow(p({ product_name: '' }))).toBeNull();
    expect(toRow(p({ code: 'abc' }))).toBeNull();
    expect(toRow(p({ images: { front_fr: { sizes: { full: { w: 1600, h: 900 } } } } }))?.needsReview).toBe(true);
    expect(toRow(p({ images: {} }))?.needsReview).toBe(true);
  });

  test('picks the most scanned, one per name', () => {
    const rows = pickForBrand(
      [p({ code: '11111111', unique_scans_n: 1 }), p({ code: '22222222', unique_scans_n: 50 }), p({ code: '33333333', product_name: 'Cicaplast Baume B5', unique_scans_n: 5 })],
      2,
    );
    expect(rows.map((r) => r.code)).toEqual(['22222222', '33333333']);
  });
});
