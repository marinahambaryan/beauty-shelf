import { imageSource } from '../image-source';

const signed = (token: string) =>
  `https://abc.supabase.co/storage/v1/object/sign/product-photos/u1/mz9-k3.jpg?token=${token}`;

describe('imageSource', () => {
  it('caches a signed photo by its storage path, whatever its token', () => {
    expect(imageSource(signed('one')).cacheKey).toBe('photo:product-photos/u1/mz9-k3.jpg');
    expect(imageSource(signed('two')).cacheKey).toBe(imageSource(signed('one')).cacheKey);
    expect(imageSource(signed('one')).uri).toBe(signed('one'));
  });
  it('keeps a cut-out apart from its photo', () => {
    const cut = 'https://abc.supabase.co/storage/v1/object/sign/product-photos/u1/mz9-k3.cut.png?token=x';
    expect(imageSource(cut).cacheKey).not.toBe(imageSource(signed('x')).cacheKey);
  });
  it('leaves public and local addresses alone', () => {
    const pub = 'https://abc.supabase.co/storage/v1/object/public/catalog-images/a.webp';
    expect(imageSource(pub)).toEqual({ uri: pub });
    expect(imageSource('file:///tmp/x.jpg')).toEqual({ uri: 'file:///tmp/x.jpg' });
  });
});
