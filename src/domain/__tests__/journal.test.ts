import {
  addDays,
  addMonths,
  addTitle,
  choicesFor,
  choicesOf,
  clock,
  dayAfterMoving,
  dayCell,
  dayCellLabel,
  dayTitle,
  deleteBody,
  entriesByDay,
  entryWhen,
  forPins,
  idsToSave,
  lastLike,
  mediaLabel,
  monthRange,
  monthRows,
  monthsShown,
  monthTitle,
  noteAfterRead,
  sameTicks,
  movePin,
  partOf,
  photoBox,
  pinHint,
  pinnedLabel,
  placeIn,
  placesOf,
  productsLabel,
  saveLabel,
  sessionOf,
  spotIn,
  stillOf,
  timeNow,
  twoShelves,
  usableOn,
  usedIn,
  usedOnLabel,
  videoTooLong,
  weekOf,
  type JournalEntry,
  type JournalPhoto,
} from '../journal';

const TODAY = '2026-12-27'; // a Sunday
const photo = (id: string, more: Partial<JournalPhoto> = {}): JournalPhoto => ({ id, kind: 'photo', durationMs: null, pins: [], path: `u/${id}.jpg`, width: 3, height: 4, url: `full/${id}`, thumbUrl: `small/${id}`, ...more });
const video = (id: string, durationMs = 12_000) => photo(id, { kind: 'video', durationMs, path: `u/${id}.mp4` });
const product = (id: string) => ({ id: `p-${id}`, libraryItemId: id, kept: null });
const entry = (id: string, day: string, time: string, more: Partial<JournalEntry> = {}): JournalEntry => ({ id, day, time, note: null, photos: [], products: [], ...more });

describe('days, weeks and months', () => {
  it('weeks start on Monday, over months and years', () => {
    expect(weekOf(TODAY)).toEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
    expect(weekOf('2026-12-28')[0]).toBe('2026-12-28');
    expect(weekOf('2027-01-01')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  });
  it('counts days over the change to summer time and leap days', () => {
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-10-25', -1)).toBe('2026-10-24');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('months: rows, range and the one before or after', () => {
    expect(monthRows('2026-12')[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', before: '2027-01-01' });
    expect(addMonths('2027-01', -1)).toBe('2026-12');
  });
  it('reads both months of a week that has two', () => {
    expect(monthsShown('2027-01-01', 'week')).toEqual(['2026-12', '2027-01']);
    expect(monthsShown('2027-01-01', 'month')).toEqual(['2027-01']);
  });
  it('names days, with the year only when it is another one', () => {
    expect(dayTitle(TODAY, TODAY)).toEqual({ title: 'Today', date: 'Sun 27 Dec' });
    expect(dayTitle('2026-12-23', TODAY)).toEqual({ title: 'Wed 23 Dec', date: null });
    expect(dayTitle('2025-09-03', TODAY).title).toBe('Wed 3 Sep 2025');
    expect(addTitle(TODAY, TODAY)).toBe('Add to today');
    expect(addTitle('2026-12-12', TODAY)).toBe('Add to Sat 12 Dec');
    expect(monthTitle('2026-12', TODAY)).toBe('December');
    expect(monthTitle('2025-12', TODAY)).toBe('December 2025');
    expect(entryWhen({ day: TODAY, time: '19:40' }, TODAY)).toBe('Sun 27 Dec, 19:40');
    expect(timeNow(new Date(2026, 11, 27, 9, 5))).toBe('09:05');
  });
});

describe('moving by a week or month', () => {
  const none = () => false;
  it('opens the last day with something saved, else the last day', () => {
    expect(dayAfterMoving(TODAY, -1, 'week', TODAY, (d) => d === '2026-12-16' || d === '2026-12-14')).toBe('2026-12-16');
    expect(dayAfterMoving(TODAY, -1, 'week', TODAY, none)).toBe('2026-12-20');
    expect(dayAfterMoving(TODAY, -1, 'month', TODAY, none)).toBe('2026-11-30');
  });
  it('comes back to today, and stops there', () => {
    expect(dayAfterMoving('2026-12-16', 1, 'week', TODAY, () => true)).toBe(TODAY);
    expect(dayAfterMoving('2026-11-30', 1, 'month', TODAY, none)).toBe(TODAY);
    expect(dayAfterMoving(TODAY, 1, 'week', TODAY, none)).toBeNull();
    expect(dayAfterMoving(TODAY, 1, 'month', TODAY, none)).toBeNull();
  });
});

describe('times of day', () => {
  it('parts of the day; after midnight is still night', () => {
    expect(['03:59', '04:00', '11:59', '12:00', '17:00', '21:59', '22:00'].map(partOf)).toEqual(['Night', 'Morning', 'Morning', 'Afternoon', 'Evening', 'Evening', 'Night']);
    expect(['03:00', '08:00', '14:59', '15:00', '23:00'].map(sessionOf)).toEqual(['evening', 'morning', 'morning', 'evening', 'evening']);
  });
  it('finds the last one at the same time of day, with products, before this moment', () => {
    const evening = entry('eve', '2026-12-25', '20:00', { products: [product('a')] });
    const all = [
      entry('later', TODAY, '21:00', { products: [product('a')] }),
      entry('photo only', '2026-12-26', '20:00', { photos: [photo('x')] }),
      entry('gone', '2026-12-26', '20:30', { products: [{ id: 'k', libraryItemId: null, kept: { brand: 'B', name: 'N', category: 'makeup' } }] }),
      entry('morning', '2026-12-26', '08:00', { products: [product('a')] }),
      evening,
    ];
    expect(lastLike(all, { day: TODAY, time: '19:00' })).toBe(evening);
    expect(lastLike(all, { day: TODAY, time: '09:00' })?.id).toBe('morning');
    expect(lastLike(all, { day: '2026-12-25', time: '20:00', id: 'eve' })).toBeNull();
    expect(lastLike([], { day: TODAY, time: '19:00' })).toBeNull();
  });
});

describe('what a day shows', () => {
  const morning = entry('m', TODAY, '08:00', { photos: [photo('am')], products: [product('a')] });
  const evening = entry('e', TODAY, '19:00', { products: [product('a'), product('b'), product('c')] });
  it('keeps entries by day, earliest first', () => {
    expect(entriesByDay([evening, entry('o', '2026-12-01', '10:00'), morning]).get(TODAY)?.map((e) => e.id)).toEqual(['m', 'e']);
  });
  it('shows the latest photo, else two products of the latest entry', () => {
    expect(dayCell([morning, evening])).toEqual({ kind: 'photo', photo: photo('am') });
    expect(dayCell([entry('l', TODAY, '21:00', { photos: [photo('pm')] }), morning])).toEqual({ kind: 'photo', photo: photo('pm') });
    expect(dayCell([evening])).toEqual({ kind: 'products', products: [product('a'), product('b')] });
    expect(dayCell(undefined)).toEqual({ kind: 'empty' });
  });
  it('says what a day has', () => {
    expect(dayCellLabel(TODAY, TODAY, 2)).toBe('Sunday 27 December, today, 2 entries');
    expect(dayCellLabel('2026-12-26', TODAY, 0)).toBe('Saturday 26 December, nothing saved');
    expect(dayCellLabel('2026-12-28', TODAY, 0)).toBe('Monday 28 December, still to come');
  });
  it('draws a removed product by its name, and leaves out one that is going', () => {
    const library = new Map([['a', { id: 'a', brand: 'Rhode', name: 'Tint', variant: 'Rosy', category: 'makeup' as const, imageUrl: 'u', ownPhoto: true }]]);
    const used = usedIn([product('a'), product('hidden'), { id: 'k', libraryItemId: null, kept: { brand: 'Old', name: 'Balm', category: 'skincare' } }], library);
    expect(used.map((u) => [u.libraryItemId, u.name, u.own])).toEqual([['a', 'Tint', true], [null, 'Balm', false]]);
  });
  it('splits many products over two shelves', () => {
    const care = (n: number) => Array.from({ length: n }, () => ({ category: 'skincare' as const }));
    const makeup = (n: number) => Array.from({ length: n }, () => ({ category: 'makeup' as const }));
    expect(twoShelves([], 5)).toEqual([]);
    expect(twoShelves(care(5), 5).map((s) => s.length)).toEqual([5]);
    expect(twoShelves([...makeup(4), ...care(3)], 5).map((s) => s.length)).toEqual([3, 4]);
    expect(twoShelves([...makeup(6), ...care(1)], 5).map((s) => s.length)).toEqual([4, 3]);
  });
  it('counts the days of the latest month a product was used in', () => {
    expect(usedOnLabel([], TODAY)).toBeNull();
    expect(usedOnLabel(['2026-12-01', '2026-12-01', '2026-12-20', '2026-11-20'], TODAY)).toBe('Used on 2 days in December');
    expect(usedOnLabel(['2025-11-20'], TODAY)).toBe('Used on 1 day in November 2025');
  });
  it('labels', () => {
    expect([0, 1, 9].map(productsLabel)).toEqual(['No products', '1 product', '9 products']);
    expect([saveLabel(3, 1), saveLabel(0, 2), saveLabel(0, 0)]).toEqual(['Save · 3', 'Save without products', null]);
  });
  it('says exactly what Delete takes', () => {
    expect(deleteBody(entry('a', TODAY, '10:00', { photos: [photo('x')], note: 'hi', products: [product('a')] }))).toBe(
      'The photo, your note and the list of products will be deleted. The products stay on your shelf.',
    );
    expect(deleteBody(entry('a', TODAY, '10:00', { photos: [photo('x'), photo('y')] }))).toBe('The 2 photos will be deleted.');
    expect(deleteBody(entry('a', TODAY, '10:00', { photos: [video('x')] }))).toBe('The video will be deleted.');
    expect(deleteBody(entry('a', TODAY, '10:00', { photos: [video('x'), photo('y'), photo('z')], note: 'hi' }))).toBe('The 2 photos, the video and your note will be deleted.');
    expect(deleteBody(entry('a', TODAY, '10:00', { note: 'hi', products: [product('a')] }))).toBe(
      'Your note and the list of products will be deleted. The products stay on your shelf.',
    );
  });
});

describe('videos', () => {
  it('counts photos and videos apart', () => {
    expect([[photo('a')], [video('a')], [photo('a'), video('b'), photo('c')], [video('a'), video('b')]].map(mediaLabel)).toEqual(['1 photo', '1 video', '2 photos and 1 video', '2 videos']);
  });
  it('says how long one is', () => {
    expect([200, 4400, 12_000, 14_990, 75_000].map(clock)).toEqual(['0:01', '0:04', '0:12', '0:15', '1:15']);
  });
  it('is 15 seconds at most, with a moment for a camera that stops late', () => {
    expect([15_000, 15_400, 15_600, 60_000].map(videoTooLong)).toEqual([false, false, true, true]);
  });
  it('stands still as its picture, never as the video file', () => {
    expect(stillOf(video('v'))).toBe('small/v');
    expect(stillOf({ ...video('v'), thumbUrl: null })).toBeNull();
    expect(stillOf(photo('p'))).toBe('full/p');
  });
});

describe('pins', () => {
  const frame = { width: 390, height: 440 };
  it('are the same spot of the photo at any size', () => {
    for (const p of [photo('tall', { width: 1200, height: 1600 }), photo('wide', { width: 1600, height: 1200 }), photo('long', { width: 1000, height: 2000 })]) {
      const small = photoBox(p, frame)!;
      const large = photoBox(p, { width: 820, height: 440 })!;
      const spot = spotIn(small, { x: 100, y: 200 });
      expect(placeIn(small, spot).x).toBeCloseTo(100);
      expect(placeIn(small, spot).y).toBeCloseTo(200);
      expect(placeIn(large, spot).y / large.height).toBeCloseTo(200 / small.height);
    }
  });
  it('fill the frame from the top, the sides evenly', () => {
    expect(photoBox(photo('tall', { width: 1200, height: 1600 }), frame)).toEqual({ left: 0, top: 0, width: 390, height: 520 });
    const wide = photoBox(photo('wide', { width: 1600, height: 1200 }), frame)!;
    expect([Math.round(wide.height), wide.left < 0, wide.left * 2 + wide.width]).toEqual([440, true, 390]);
    expect(photoBox(photo('unknown', { width: null }), frame)).toBeNull();
  });
  it('stay inside the photo', () => {
    expect(spotIn({ left: 0, top: 0, width: 100, height: 100 }, { x: -5, y: 120 })).toEqual({ x: 0, y: 1 });
  });
  it('move, also to another photo, and come off', () => {
    const one = [photo('a'), photo('b')];
    const put = movePin(one, 'p-1', { photoId: 'a', x: 0.1, y: 0.2 });
    expect(put.map((p) => p.pins)).toEqual([[{ productId: 'p-1', x: 0.1, y: 0.2 }], []]);
    const moved = movePin(put, 'p-1', { photoId: 'b', x: 0.3, y: 0.4 });
    expect(moved.map((p) => p.pins.length)).toEqual([0, 1]);
    expect(movePin(moved, 'p-1', null).map((p) => p.pins.length)).toEqual([0, 0]);
    expect(pinnedLabel(moved, 'a', 'p-1')).toBe('Move from photo 2');
    expect(pinnedLabel(moved, 'b', 'p-1')).toBe('Move here');
    expect(pinnedLabel(moved, 'b', 'p-2')).toBeNull();
  });
  it('makeup first, and what to do', () => {
    expect(forPins([{ category: 'skincare' as const, n: 1 }, { category: 'makeup' as const, n: 2 }]).map((u) => u.n)).toEqual([2, 1]);
    expect([0, 1, 3].map(pinHint)).toEqual([
      'Your lips for a gloss, your cheeks for a blush. Pins are optional.',
      '1 product pinned. Tap a pin to take it off.',
      '3 products pinned. Tap a pin to take it off.',
    ]);
  });
});

describe('choosing products', () => {
  const item = (id: string, more = {}) => ({
    id,
    catalogueVariantId: id,
    brand: 'B',
    name: id,
    variant: null,
    ownershipStatus: 'owned' as 'owned' | 'finished' | 'wishlist',
    usageStatus: null,
    openedOn: null as string | null,
    packExpiresOn: null,
    archivedAt: null as string | null,
    createdAt: '2026-01-01T00:00:00Z',
    finishedAt: null as string | null,
    ...more,
  });
  it('offers what you could have used that day', () => {
    expect(usableOn(item('have'), TODAY)).toBe(true);
    expect(usableOn(item('want', { ownershipStatus: 'wishlist' }), TODAY)).toBe(false);
    const finished = item('f', { ownershipStatus: 'finished', finishedAt: '2026-12-20' });
    expect([usableOn(finished, '2026-12-20'), usableOn(finished, '2026-12-21')]).toEqual([true, false]);
    const archived = item('a', { archivedAt: '2026-12-20T12:00:00Z' });
    expect([usableOn(archived, '2026-12-19'), usableOn(archived, '2026-12-22')]).toEqual([true, false]);
  });
  it('one tick for each product: the routine in its order, then open, then the rest', () => {
    const entries = [
      item('r2'),
      item('open', { openedOn: '2026-12-01' }),
      item('r1'),
      item('spare', { usageStatus: 'unopened' }),
      item('twin1', { catalogueVariantId: 'twin', openedOn: '2026-11-01' }),
      item('twin2', { catalogueVariantId: 'twin', usageStatus: 'unopened' }),
      item('want', { ownershipStatus: 'wishlist' }),
    ];
    const choices = choicesFor(entries, new Set(['r1', 'r2']), TODAY);
    expect(choices.map((c) => [c.entry.id, c.group])).toEqual([['r1', 'routine'], ['r2', 'routine'], ['open', 'open'], ['twin1', 'open'], ['spare', 'rest']]);
    expect(choicesOf(choices, ['twin2', 'want'])).toEqual(['twin']);
    expect(idsToSave(choices, new Set(['twin', 'r1']))).toEqual(['r1', 'twin1']);
    // Changing an entry keeps the very one it had.
    expect(idsToSave(choices, new Set(['twin']), ['twin2'])).toEqual(['twin2']);
  });
  it('keeps what is already in the entry, wherever it is now', () => {
    const choices = choicesFor([item('gone', { ownershipStatus: 'wishlist' })], new Set(), TODAY, ['gone']);
    expect(choices.map((c) => c.entry.id)).toEqual(['gone']);
  });
  it('works out where a product goes from its name', () => {
    const makeup = (name: string) => placesOf({ category: 'makeup', name });
    expect(makeup('Pocket Blush')).toEqual(['cheeks']);
    expect(makeup('Lip + Cheek')).toEqual(['cheeks', 'lips']);
    expect(makeup('Lip Liner')).toEqual(['lips']);
    expect(makeup('Eyebrow Pencil')).toEqual(['brows']);
    expect(makeup('Lash Clash Mascara')).toEqual(['eyes']);
    expect(makeup('Eyeliner Pen')).toEqual(['eyes']);
    expect(makeup('Skin Tint SPF 30')).toEqual(['skin']);
    expect(makeup('Water Tint')).toEqual(['lips']);
    expect(makeup('Setting Powder')).toEqual(['skin']);
    expect(makeup('Something')).toEqual([]);
    expect(placesOf({ category: 'skincare', name: 'Eye Cream' })).toEqual(['skin', 'eyes']);
    expect(placesOf({ category: 'skincare', name: 'Lip Sleeping Mask' })).toEqual(['lips']);
    expect(placesOf({ category: 'fragrance', name: 'Rose' })).toEqual([]);
  });
});

describe('a note changed on another device', () => {
  it('takes the place of the old one here', () => {
    expect(noteAfterRead('old', 'old', 'new')).toBe('new');
    expect(noteAfterRead('old ', 'old', '')).toBe('');
  });
  it('leaves what you are writing alone', () => {
    expect(noteAfterRead('old and more', 'old', 'new')).toBe('old and more');
    // Your own, once it's saved.
    expect(noteAfterRead('mine ', '', 'mine')).toBe('mine ');
  });
});

it('knows when what you ticked is as it was', () => {
  expect(sameTicks(new Set(), new Set())).toBe(true);
  expect(sameTicks(new Set(['a', 'b']), new Set(['b', 'a']))).toBe(true);
  expect(sameTicks(new Set(['a']), new Set(['b']))).toBe(false);
  expect(sameTicks(new Set(), new Set(['a']))).toBe(false);
});
