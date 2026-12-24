import { chosenFirst, cleanFound, nameForPhoto, shopName, slugTitle, type OnlineFound } from '../find-online';

describe('cleanFound (D81)', () => {
  it('keeps only https photos and shops, a few of each', () => {
    const found = cleanFound({
      photos: [
        { thumb: 'https://t/1.jpg', full: 'https://f/1.jpg', page: 'https://shop.com/p', host: 'shop.com' },
        { thumb: 'http://t/2.jpg', full: 'https://f/2.jpg', page: '', host: 'x' },
        ...Array.from({ length: 12 }, (_, i) => ({ thumb: `https://t/${i}`, full: `https://f/${i}`, page: 'javascript:x', host: 'h' })),
      ] as unknown as OnlineFound['photos'],
      shops: [
        { title: '', url: 'https://www.yesstyle.com/p', host: 'yesstyle.com', thumb: 'http://no' },
        { title: 'Bad', url: 'http://plain.com', host: 'plain.com', thumb: null },
      ],
    });
    expect(found.photos).toHaveLength(13);
    expect(found.photos[0]).toEqual({ thumb: 'https://t/1.jpg', full: 'https://f/1.jpg', page: 'https://shop.com/p', host: 'shop.com', title: '' });
    expect(found.photos[1]!.page).toBe(found.photos[1]!.full);
    expect(found.shops).toEqual([{ title: 'yesstyle.com', url: 'https://www.yesstyle.com/p', host: 'yesstyle.com', thumb: null }]);
  });

  it('copes with nothing', () => {
    expect(cleanFound(null)).toEqual({ photos: [], shops: [] });
  });
});

describe('shopName', () => {
  it('names a shop from its address', () => {
    expect(shopName('yesstyle.com')).toBe('Yesstyle');
    expect(shopName('www.round-lab.com')).toBe('Round lab');
    expect(shopName('global.oliveyoung.com')).toBe('Oliveyoung');
    expect(shopName('sephora.co.uk')).toBe('Sephora');
  });
});

test('a page address as words', () => {
  expect(slugTitle('https://roundlab.com/products/birch-moisturizing-toner?variant=1')).toBe('birch moisturizing toner');
  expect(slugTitle('https://www.amazon.com/ROUND-LAB-Moisturizing-Hyaluronic-Alcohol-Free/dp/B093WJRD1C')).toBe('ROUND LAB Moisturizing Hyaluronic Alcohol Free');
  expect(slugTitle('not a url')).toBe('');
});

describe('the chosen photo names it first (D112)', () => {
  const photo = { full: 'https://f/birch.jpg', thumb: 'https://t/birch.jpg' };
  const source = { title: 'ROUND LAB Birch Juice Moisturizing Toner 300ml | YesStyle', page: 'https://www.yesstyle.com/en/birch/info.html', host: 'yesstyle.com' };

  it('takes the name and the shop from the photo’s own page', () => {
    expect(nameForPhoto(source, photo, 'Round Lab', 'toner')).toEqual({
      name: 'Birch Juice Moisturizing Toner',
      brand: 'Round Lab',
      shops: [{ url: source.page, host: 'yesstyle.com' }],
      photo: photo.full,
      photoThumb: photo.thumb,
    });
  });
  it('uses the page address when the photo has no title, and gives up when neither names it', () => {
    expect(nameForPhoto({ title: '', page: 'https://roundlab.com/products/1025-dokdo-toner', host: 'roundlab.com' }, photo, 'Round Lab', 'toner')?.name).toBe('1025 Dokdo Toner');
    expect(nameForPhoto({ title: 'Toner | Round Lab Official', page: 'https://roundlab.com/', host: 'roundlab.com' }, photo, 'Round Lab', 'toner')).toBeNull();
  });
  it('puts it first, joined with the same name from other shops', () => {
    const chosen = nameForPhoto(source, photo, 'Round Lab', 'toner');
    const others = [
      { name: '1025 Dokdo Toner', brand: 'Round Lab', shops: [{ url: 'https://a/1', host: 'a.com' }, { url: 'https://b/1', host: 'b.com' }], photo: null, photoThumb: null },
      { name: 'Birch Juice Moisturizing Toner', brand: null, shops: [{ url: 'https://c/1', host: 'c.com' }], photo: 'https://other.jpg', photoThumb: null },
    ];
    const list = chosenFirst(others, chosen);
    expect(list.map((n) => n.name)).toEqual(['Birch Juice Moisturizing Toner', '1025 Dokdo Toner']);
    expect(list[0]?.photo).toBe(photo.full);
    expect(list[0]?.shops.map((s) => s.host)).toEqual(['yesstyle.com', 'c.com']);
    expect(chosenFirst(others, null)).toEqual(others);
  });
});
