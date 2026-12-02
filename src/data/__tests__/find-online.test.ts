import { cleanFound, shopName, slugTitle, type OnlineFound } from '../find-online';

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
