import { shownOwnPhotoPath } from '../library';

const base = { source: 'personal' as const, productId: null, photoPath: null, imagePath: 'u/me.jpg', keepOwnPhoto: false, imageUrl: null };

describe('which own photo is shown (D63)', () => {
  test('added yourself: your photo, as a Polaroid, until it is approved', () => {
    expect(shownOwnPhotoPath(base)).toBe('u/me.jpg');
  });
  test('approved with a catalogue photo: the catalogue photo, unless you keep your Polaroid', () => {
    const approved = { ...base, productId: 'p1', imageUrl: 'https://x/catalogue.jpg' };
    expect(shownOwnPhotoPath(approved)).toBeNull();
    expect(shownOwnPhotoPath({ ...approved, keepOwnPhoto: true })).toBe('u/me.jpg');
  });
  test('a catalogue photo waiting for review (put in uncut) does not replace yours (D94)', () => {
    const approved = { ...base, productId: 'p1', imageUrl: 'https://x/catalogue.jpg' };
    expect(shownOwnPhotoPath({ ...approved, catalogueNeedsReview: true })).toBe('u/me.jpg');
  });
  test('approved without a catalogue photo yet: still yours', () => {
    expect(shownOwnPhotoPath({ ...base, productId: 'p1' })).toBe('u/me.jpg');
  });
  test('your photo on a catalogue product always shows; none means none', () => {
    expect(shownOwnPhotoPath({ ...base, source: 'catalog', productId: 'p1', imageUrl: 'https://x/c.jpg', imagePath: null, photoPath: 'u/mine.jpg' })).toBe('u/mine.jpg');
    expect(shownOwnPhotoPath({ ...base, imagePath: null })).toBeNull();
  });
});
