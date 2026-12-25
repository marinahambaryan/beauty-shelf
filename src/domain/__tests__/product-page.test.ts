// The page reader that runs in the product-from-link server function, tested on made-up pages.
import {
  charsetOf,
  decodeEntities,
  fromShopifyJson,
  guessCategory,
  isFrontPage,
  isPrivateAddress,
  mergeProducts,
  missingOf,
  normaliseLink,
  parseProductPage,
  shopifyJsonUrl,
  tidyBrand,
  tidyName,
} from '../../../supabase/functions/_shared/product-page';

const ld = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

describe('parseProductPage', () => {
  it('reads schema.org Product data', () => {
    const html = `<html><head><title>Selin Dew Drops Toner | Glowmart</title>${ld({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Dew Drops Toner',
      brand: { '@type': 'Brand', name: 'Selin' },
      image: ['/img/dew.jpg'],
      gtin13: '0123456789012',
      size: '150 ml',
      description: 'A watery toner.',
    })}</head></html>`;
    expect(parseProductPage(html, 'https://www.glowmart.example/p/dew-drops')).toEqual({
      brand: 'Selin',
      name: 'Dew Drops Toner',
      variant: '150 ml',
      variants: [],
      category: 'skincare',
      imageUrl: 'https://www.glowmart.example/img/dew.jpg',
      images: ['https://www.glowmart.example/img/dew.jpg'],
      barcode: '0123456789012',
      site: 'glowmart.example',
    });
  });

  it('finds the product inside @graph and picks the variant in the link', () => {
    const html = ld({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebSite', name: 'Glowmart' },
        {
          '@type': 'ProductGroup',
          name: 'Velvet Lip',
          brand: 'Haro',
          image: { url: 'https://cdn.example/lip.jpg' },
          hasVariant: [
            { '@type': 'Product', name: 'Velvet Lip - 03 Rosewood', color: '03 Rosewood', gtin12: '012345678905', url: 'https://haro.example/products/velvet-lip?variant=11' },
            { '@type': 'Product', name: 'Velvet Lip - 05 Cinema', color: '05 Cinema', gtin12: '012345678912', url: 'https://haro.example/products/velvet-lip?variant=12' },
          ],
        },
      ],
    });
    const p = parseProductPage(html, 'https://haro.example/products/velvet-lip?variant=12');
    expect(p).toMatchObject({ brand: 'Haro', name: 'Velvet Lip', variant: '05 Cinema', barcode: '012345678912', category: 'makeup' });
    expect(p.variants).toEqual(['03 Rosewood', '05 Cinema']);
  });

  it('falls back to share-preview tags and tidies the title', () => {
    const html = `<head>
      <meta property="og:title" content="Selin Dew Drops Toner &amp; Mist | Glowmart">
      <meta property="og:image" content="//cdn.glowmart.example/dew.jpg">
      <meta property="product:brand" content="Selin">
    </head>`;
    expect(parseProductPage(html, 'https://glowmart.example/p/1')).toMatchObject({
      brand: 'Selin',
      name: 'Dew Drops Toner & Mist',
      imageUrl: 'https://cdn.glowmart.example/dew.jpg',
      category: 'skincare',
    });
  });

  it('copes with a page that says almost nothing', () => {
    const p = parseProductPage('<title>Item 4471</title>', 'https://shop.example/x');
    expect(p).toMatchObject({ brand: null, name: 'Item 4471', imageUrl: null, category: null });
    expect(missingOf(p)).toEqual(['brand', 'photo']);
  });

  it('ignores broken JSON-LD', () => {
    const html = `<script type="application/ld+json">{ not json</script><meta property="og:title" content="Rose Balm">`;
    expect(parseProductPage(html, 'https://a.example/b').name).toBe('Rose Balm');
  });
});

describe('Shopify product JSON', () => {
  const data = {
    title: 'Cloud Cream',
    vendor: 'Haro',
    type: 'Moisturiser',
    featured_image: '//cdn.shopify.example/cloud.jpg',
    variants: [
      { id: 1, title: '50 ml', barcode: '1234567890128' },
      { id: 2, title: '100 ml', barcode: '1234567890135' },
    ],
  };
  it('reads vendor, variants and the variant in the link', () => {
    expect(fromShopifyJson(data, 'https://haro.example/products/cloud-cream?variant=2')).toMatchObject({
      brand: 'Haro',
      name: 'Cloud Cream',
      variant: '100 ml',
      variants: ['50 ml', '100 ml'],
      barcode: '1234567890135',
      imageUrl: 'https://cdn.shopify.example/cloud.jpg',
      category: 'skincare',
    });
  });
  it('treats "Default Title" as no variant', () => {
    const one = fromShopifyJson({ title: 'Rose Balm', vendor: 'Fenwick', variants: [{ id: 9, title: 'Default Title' }] }, 'https://f.example/products/rose-balm');
    expect(one).toMatchObject({ variant: null, variants: [] });
  });
  it('knows where the JSON lives', () => {
    expect(shopifyJsonUrl('https://haro.example/products/cloud-cream?variant=2#x')).toBe('https://haro.example/products/cloud-cream.js');
    expect(shopifyJsonUrl('https://haro.example/collections/all')).toBeNull();
  });
  it('fills gaps from the page', () => {
    const a = fromShopifyJson({ title: 'Mist', vendor: 'Selin', variants: [] }, 'https://s.example/products/mist')!;
    const merged = mergeProducts(a, { ...a, brand: 'X', imageUrl: 'https://s.example/m.jpg', images: ['https://s.example/m.jpg'], variants: [] });
    expect(merged).toMatchObject({ brand: 'Selin', imageUrl: 'https://s.example/m.jpg', images: ['https://s.example/m.jpg'] });
  });
});

describe('helpers', () => {
  it('decodes entities', () => {
    expect(decodeEntities('Kiehl&#39;s &amp; Co &#x2014; &quot;x&quot;')).toBe('Kiehl\'s & Co — "x"');
  });
  it('tidies names', () => {
    expect(tidyName('Selin Dew Drops Toner - Glowmart', 'Selin', 'glowmart.com')).toBe('Dew Drops Toner');
    expect(tidyName('Lip - Night Edition', null, 'glowmart.com')).toBe('Lip - Night Edition');
    // How many shades there are isn't part of the name (D108).
    expect(tidyName('BB Cream - 6 Colors', null, 'yesstyle.com')).toBe('BB Cream');
    expect(tidyName('Air Cushion (3 Shades)', null, 'yesstyle.com')).toBe('Air Cushion');
    expect(tidyName('Serum 10 Colors Edition', null, 'yesstyle.com')).toBe('Serum 10 Colors Edition');
  });
  it('guesses categories', () => {
    expect(guessCategory('Black Saffron Eau de Parfum')).toBe('fragrance');
    expect(guessCategory('Curl Defining Shampoo')).toBe('haircare');
    expect(guessCategory('Soft Pinch Liquid Blush')).toBe('makeup');
    expect(guessCategory('Resurrection Hand Balm')).toBe('body');
    // Lip care is skincare; lip colour is makeup.
    expect(guessCategory('Nourishing Lip Balm')).toBe('skincare');
    expect(guessCategory('Lip Sleeping Mask')).toBe('skincare');
    expect(guessCategory('Velvet Lip Tint')).toBe('makeup');
    expect(guessCategory('Matte Lipstick')).toBe('makeup');
    // D108: a face spray is skincare; BB/CC creams and tinted moisturisers are makeup; a body spray is fragrance.
    expect(guessCategory('Hypochlorous Acid Rescue Spray')).toBe('skincare');
    expect(guessCategory('BB Cream - 6 Colors')).toBe('makeup');
    expect(guessCategory('Skin Like Tinted Moisturizer')).toBe('makeup');
    expect(guessCategory('Hair Spray')).toBe('haircare');
    expect(guessCategory('Setting Spray')).toBe('makeup');
    expect(guessCategory('Vanilla Body Spray')).toBe('fragrance');
    expect(guessCategory('Something')).toBeNull();
  });
  it('ignores what a product leaves out', () => {
    expect(guessCategory('Fragrance-Free Moisturiser')).toBe('skincare');
    expect(guessCategory('Ultra Facial Cream, fragrance free')).toBe('skincare');
    expect(guessCategory('Daily Lotion without added perfume')).toBe('skincare');
    expect(guessCategory('Waterproof Mascara Paraben-free')).toBe('makeup');
    expect(guessCategory('Oil-Free Foundation')).toBe('makeup');
    expect(guessCategory('Sulfate free shampoo')).toBe('haircare');
  });
  it('puts eye and brow products, tools and body products in the right place', () => {
    expect(guessCategory('Volume & Curl Mascara')).toBe('makeup');
    expect(guessCategory('Lash Conditioner')).toBe('makeup');
    expect(guessCategory('Brow Gel')).toBe('makeup');
    expect(guessCategory('Eyelash Curler')).toBe('tools');
    expect(guessCategory('Kabuki Brushes')).toBe('tools');
    expect(guessCategory('Body Powder')).toBe('body');
    expect(guessCategory('Setting Powder')).toBe('makeup');
    expect(guessCategory('Hair Mask')).toBe('haircare');
    expect(guessCategory('Shower Gel')).toBe('body');
    expect(guessCategory('Body Mist')).toBe('fragrance');
  });
  it('knows skincare that used to land elsewhere (D104)', () => {
    expect(guessCategory('Wonder Releaf Centella Spot Patch')).toBe('skincare');
    expect(guessCategory('Luminous Ceramide Sleeping Pack')).toBe('skincare');
    expect(guessCategory('Heartleaf 77% Clear Pad')).toBe('skincare');
    expect(guessCategory('Rice Enzyme Brightening Cleansing Powder')).toBe('skincare');
    expect(guessCategory('Pro-Collagen Black Cherry Cleansing Balm')).toBe('skincare');
    expect(guessCategory('Peach 77 Niacin Conditioning Milk')).toBe('skincare');
    expect(guessCategory('Facial Mist')).toBe('skincare');
    expect(guessCategory('Makeup Setting Mist')).toBe('makeup');
  });
  it('is not fooled by fragrance in an ingredient list or a "none" (D104)', () => {
    expect(guessCategory(null, 'Calms spots overnight. Ingredients: Hydrocolloid, Centella Extract, Fragrance (Parfum)')).toBeNull();
    expect(guessCategory(null, 'An overnight mask. Contains no artificial fragrance.')).toBe('skincare');
    expect(guessCategory(null, 'Fragrance: none')).toBeNull();
    expect(guessCategory(null, 'Unscented and gentle')).toBeNull();
    expect(guessCategory(null, 'A warm amber perfume.\nIngredients: Alcohol, Parfum')).toBe('fragrance');
  });
  it('lets an earlier text decide before a later one', () => {
    // Name first, then a description that mentions hair and fragrance.
    expect(guessCategory('Skin Tint Foundation', 'Lightweight, fragrance-free and kind to hair and skin')).toBe('makeup');
    expect(guessCategory(null, 'Nameless', 'A rich hand cream')).toBe('body');
  });
});

describe('which links may be read', () => {
  it('accepts web pages, adding https:// when it is missing', () => {
    expect(normaliseLink('  glowmart.com/p/1 ')?.toString()).toBe('https://glowmart.com/p/1');
    expect(normaliseLink('Look: https://glowmart.com/p/1#reviews')?.toString()).toBe('https://glowmart.com/p/1');
  });
  it('refuses anything that is not a public web page', () => {
    for (const bad of [
      'javascript:alert(1)',
      'file:///etc/passwd',
      'http://localhost/x',
      'http://127.0.0.1/x',
      'http://10.0.0.5/x',
      'http://169.254.169.254/latest',
      'http://[::1]/x',
      'https://user:pw@shop.example/x',
      'https://shop.example:8443/x',
      'http://printer.local/',
      'not a link',
    ]) {
      expect(normaliseLink(bad)).toBeNull();
    }
  });
  it('knows private addresses', () => {
    expect(isPrivateAddress('192.168.1.2')).toBe(true);
    expect(isPrivateAddress('100.64.0.1')).toBe(true);
    expect(isPrivateAddress('::ffff:10.0.0.1')).toBe(true);
    expect(isPrivateAddress('fd00::1')).toBe(true);
    expect(isPrivateAddress('93.184.216.34')).toBe(false);
    expect(isPrivateAddress('2606:4700::1')).toBe(false);
  });
});

describe('page photos for the reviewer (D38)', () => {
  it('collects up to six distinct photos from every source', () => {
    const imgs = Array.from({ length: 8 }, (_, i) => `/img/${i}.jpg`);
    const html = `<meta property="og:image" content="https://cdn.example/og.jpg">${ld({ '@type': 'Product', name: 'Mist', image: imgs })}`;
    const p = parseProductPage(html, 'https://shop.example/p/mist');
    expect(p.images).toHaveLength(6);
    expect(p.images[0]).toBe('https://shop.example/img/0.jpg');
    expect(new Set(p.images).size).toBe(6);
  });
  it('reads Shopify’s image list', () => {
    const p = fromShopifyJson({ title: 'Balm', vendor: 'Haro', images: ['//cdn.shop.example/a.jpg', '//cdn.shop.example/a.jpg', '//cdn.shop.example/b.jpg'], variants: [] }, 'https://haro.example/products/balm');
    expect(p?.images).toEqual(['https://cdn.shop.example/a.jpg', 'https://cdn.shop.example/b.jpg']);
  });
});

describe('charsetOf', () => {
  it('goes by the server, then the page, then UTF-8', () => {
    expect(charsetOf('text/html; charset=windows-1251', '<meta charset="utf-8">')).toBe('windows-1251');
    expect(charsetOf('text/html', '<html><meta charset="EUC-KR">')).toBe('euc-kr');
    expect(charsetOf('text/html', '<meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1">')).toBe('iso-8859-1');
    expect(charsetOf('text/html', '<title>Toner</title>')).toBe('utf-8');
  });
});

describe('tidyBrand', () => {
  test.each([
    ['Anua US', 'Anua'],
    ['COSRX Official', 'COSRX'],
    ['Purito Global Store', 'Purito'],
    ['Round Lab (UK)', 'Round Lab'],
    ['Skin1004 Official Shop', 'Skin1004'],
    // Names that only look like it.
    ['Love us', 'Love us'],
    ['The Body Shop', 'The Body Shop'],
    ['Global', 'Global'],
    ['Rare Beauty', 'Rare Beauty'],
  ])('%s → %s', (from, to) => {
    expect(tidyBrand(from)).toBe(to);
  });
});

describe('shop titles that say too much', () => {
  it('takes the shop off the front and the search words off the end', () => {
    const amazon = 'Amazon.com: COSRX Snail Mucin 96% Repairing Face Serum, Korean Skin Care 3.38 Fl Oz | Snail Mucin Repairing Essence for Korean Glass Skin';
    expect(tidyName(amazon, null, 'amazon.com')).toBe('COSRX Snail Mucin 96% Repairing Face Serum');
    expect(tidyName('Amazon.co.uk: CeraVe Moisturising Cream : Beauty', 'CeraVe', 'amazon.co.uk')).toBe('Moisturising Cream');
  });
  it('leaves ordinary names alone', () => {
    expect(tidyName('Relief Sun : Rice + Niacinamide (SPF50+ PA++++)', 'Beauty of Joseon', 'beautyofjoseon.com')).toBe('Relief Sun : Rice + Niacinamide (SPF50+ PA++++)');
    expect(tidyName('Niacinamide 10% + Zinc 1%', 'The Ordinary', 'theordinary.com')).toBe('Niacinamide 10% + Zinc 1%');
  });
});

describe('isFrontPage', () => {
  const page = (html: string, url: string) => isFrontPage(url, parseProductPage(html, url));
  it('knows a shop’s front page from a product', () => {
    expect(page('<title>COSRX | EXPECTING TOMORROW</title>', 'https://www.cosrx.com/')).toBe(true);
    expect(page('<title>Shop</title>', 'https://www.cosrx.com/en-us/')).toBe(true);
    expect(page('<title>Snail Essence</title>', 'https://www.cosrx.com/products/snail')).toBe(false);
    expect(page(ld({ '@type': 'Product', name: 'Serum', brand: 'Selin' }), 'https://selin.am/')).toBe(false);
  });
});
