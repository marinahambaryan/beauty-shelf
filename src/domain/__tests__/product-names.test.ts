import { brandAsWritten, distinctiveWords, isShortName, nameCandidates, nameFromTitle, splitBrand, searchWords } from '../product-names';

describe('short names (D82)', () => {
  test.each([
    ['toner', true],
    ['Hydrating night cream', true],
    ['lip tint', true],
    ['Toner 200 ml', true],
    ['Birch Juice Moisturizing Toner', false],
    ['1025 Dokdo', false],
    ['Addict Lipstick', false],
    ['Face Toners Washes Makeup Removers Skin Care Beauty', true],
    ['', false],
  ])('%s → %s', (name, short) => {
    expect(isShortName(name)).toBe(short);
  });
});

describe('names from shop page titles', () => {
  test('takes off the brand, the size and the shop', () => {
    expect(nameFromTitle('ROUND LAB Birch Juice Moisturizing Toner 300ml | YesStyle', 'Round Lab', 'toner')).toBe('Birch Juice Moisturizing Toner');
    expect(nameFromTitle('1025 Dokdo Toner – Round Lab', 'roundlab', 'toner')).toBe('1025 Dokdo Toner');
    expect(nameFromTitle('Round Lab Pine Calming Cica Toner (200 ml) - Stylevana', 'Round Lab', 'toner')).toBe('Pine Calming Cica Toner');
  });
  test('skips titles that are only the kind of product, or not what was typed', () => {
    expect(nameFromTitle('Toner | Round Lab Official', 'Round Lab', 'toner')).toBeNull();
    expect(nameFromTitle('Round Lab 1025 Dokdo Cleanser', 'Round Lab', 'toner')).toBeNull();
  });
  test('groups the same product from several shops, most shops first, with a photo', () => {
    const pages = [
      { title: 'Round Lab 1025 Dokdo Toner 200ml', url: 'https://a.com/1', host: 'a.com', thumb: null },
      { title: 'ROUND LAB BIRCH JUICE MOISTURIZING TONER', url: 'https://b.com/1', host: 'b.com', thumb: 'https://t/b' },
      { title: 'Birch Juice Moisturizing Toner – Round Lab', url: 'https://c.com/1', host: 'c.com', thumb: null },
      { title: 'Round Lab Birch Juice Moisturizing Toner 300 ml', url: 'https://d.com/1', host: 'd.com', thumb: null },
    ];
    const photos = [{ full: 'https://f/a', thumb: 'https://t/a', page: 'https://a.com/1' }];
    const found = nameCandidates('Round Lab', 'toner', pages, photos);
    expect(found.map((f) => f.name)).toEqual(['Birch Juice Moisturizing Toner', '1025 Dokdo Toner']);
    expect(found[0]!.shops.map((s) => s.host)).toEqual(['b.com', 'c.com', 'd.com']);
    expect(found[0]!.photo).toBe('https://t/b');
    expect(found[1]!.photo).toBe('https://f/a');
  });
});

test('words to leave out of the search', () => {
  expect(distinctiveWords('1025 Dokdo Toner', 'toner')).toEqual(['dokdo']);
  expect(distinctiveWords('Birch Juice Moisturizing Toner', 'toner')).toEqual(['birch', 'juice']);
});

test('the brand as shop pages write it', () => {
  expect(brandAsWritten('ROUND LAB 1025 Dokdo Toner 200ml', 'roundlab')).toBe('Round Lab');
  expect(brandAsWritten('1025 Dokdo Toner – Round Lab', 'roundlab')).toBe('Round Lab');
  expect(brandAsWritten('Dr.Jart+ Cicapair Cream', 'drjart')).toBe('Dr.Jart+');
  expect(brandAsWritten('Some other title', 'roundlab')).toBeNull();
});

describe('splitBrand', () => {
  const brands = ['Anua', 'The', 'The Ordinary', 'Round Lab', 'L’Oréal', 'Essence'];
  it('takes a brand we know off the front, as we write it', () => {
    expect(splitBrand('anua peach serum', brands)).toEqual({ brand: 'Anua', name: 'peach serum' });
    expect(splitBrand(' the ordinary niacinamide', brands)).toEqual({ brand: 'The Ordinary', name: 'niacinamide' });
    expect(splitBrand('roundlab', brands)).toEqual({ brand: 'Round Lab', name: '' });
  });
  it('leaves the rest as typed', () => {
    expect(splitBrand('peach serum anua', brands)).toEqual({ brand: '', name: 'peach serum anua' });
    expect(splitBrand('anuash serum', brands)).toEqual({ brand: '', name: 'anuash serum' });
    expect(splitBrand('essence toner', brands)).toEqual({ brand: '', name: 'essence toner' });
  });
});

describe('searchWords', () => {
  it('drops the full stop an iPhone makes of two spaces', () => {
    expect(searchWords('purito. cream')).toBe('purito cream');
    expect(searchWords('cerave, cleanser ')).toBe('cerave cleanser');
  });
  it('keeps punctuation inside a word, and SPF 50+', () => {
    expect(searchWords('No.7 l’oréal spf 50+')).toBe('No.7 l’oréal spf 50+');
  });
  it('takes hyphens and spf50 as two words', () => {
    expect(searchWords('lip-balm')).toBe('lip balm');
    expect(searchWords('Oat-In SPF50+')).toBe('Oat In spf 50+');
  });
  it('leaves out what no name matches', () => {
    expect(searchWords('anua (77')).toBe('anua 77');
    expect(searchWords('anua & toner')).toBe('anua toner');
    expect(searchWords('“Glow” serum\u200B')).toBe('Glow serum');
    expect(searchWords('🌸')).toBe('🌸');
  });
  it('leaves punctuation typed on its own, so it doesn’t list everything', () => {
    expect(searchWords('...')).toBe('...');
  });
});

test('search drops the full stops of other alphabets too', () => {
  expect(searchWords('Վարդի քսուք։')).toBe('Վարդի քսուք');
  expect(searchWords('زيت الورد؟')).toBe('زيت الورد');
  expect(searchWords('독도 토너')).toBe('독도 토너');
  expect(searchWords('Lip 💋')).toBe('Lip');
});
