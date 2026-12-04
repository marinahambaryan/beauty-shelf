import { base64ToBytes, cutoutPathOf } from '../cutout';
import { photoToShow, type LibraryEntry } from '../library';

const entry = (over: Partial<LibraryEntry> = {}) =>
  ({
    source: 'personal',
    productId: null,
    photoPath: null,
    imagePath: 'u/shop.jpg',
    keepOwnPhoto: false,
    showPolaroid: false,
    imageUrl: null,
    ownPhoto: false,
    ownCutout: false,
    hasCutout: false,
    ...over,
  }) as LibraryEntry;

describe('cut-outs (D85)', () => {
  it('lives next to its photo', () => {
    expect(cutoutPathOf('u/123-abc.jpg')).toBe('u/123-abc.cut.png');
    expect(cutoutPathOf('u/cover.png')).toBeNull();
  });

  it('shows the cut-out when there is one, as a bottle', () => {
    const urls = new Map([
      ['u/shop.jpg', 'signed-photo'],
      ['u/shop.cut.png', 'signed-cut'],
    ]);
    expect(photoToShow(entry(), urls)).toMatchObject({ imageUrl: 'signed-cut', ownPhoto: false, ownCutout: true, hasCutout: true });
  });

  it('shows the Polaroid when they chose it, and remembers there is a cut-out', () => {
    const urls = new Map([
      ['u/shop.jpg', 'signed-photo'],
      ['u/shop.cut.png', 'signed-cut'],
    ]);
    expect(photoToShow(entry({ showPolaroid: true }), urls)).toMatchObject({ imageUrl: 'signed-photo', ownPhoto: true, ownCutout: false, hasCutout: true });
  });

  it('is a Polaroid as before without a cut-out', () => {
    expect(photoToShow(entry(), new Map([['u/shop.jpg', 'signed-photo']]))).toMatchObject({ imageUrl: 'signed-photo', ownPhoto: true, hasCutout: false });
  });

  it('decodes base64 without atob', () => {
    expect(Array.from(base64ToBytes('AAEC/w=='))).toEqual([0, 1, 2, 255]);
    expect(Array.from(base64ToBytes('aGk='))).toEqual([104, 105]);
  });
});
