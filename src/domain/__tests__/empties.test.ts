import { emptiesByMonth, emptiesOf, lastedByEvent, lastedLabel, ordinal, usuallyLasts, type Emptied } from '../empties';
import type { ProductEvent } from '../events';

const entry = (o: Partial<Emptied> = {}): Emptied => ({
  id: 'a',
  catalogueVariantId: 'v',
  brand: 'Anua',
  name: 'Azelaic Acid Serum',
  variant: '30 ml',
  ownershipStatus: 'owned',
  onList: false,
  timesUsedUp: 0,
  finishedAt: null,
  openedOn: null,
  archivedAt: null,
  ...o,
});
let n = 0;
const ev = (at: string, type: ProductEvent['type'], o: Partial<ProductEvent> = {}): ProductEvent => ({ id: `e${++n}`, libraryItemId: 'a', type, from: null, to: null, at: `${at}T12:00:00Z`, ...o });

describe('emptiesOf', () => {
  test('one entry used up twice: each with its own dates, newest first', () => {
    const events = [
      ev('2026-08-15', 'opened', { openedOn: '2026-08-15' }),
      ev('2026-10-03', 'finished', { id: 'first' }),
      ev('2026-10-12', 'opened', { openedOn: '2026-10-12' }),
      ev('2026-12-26', 'finished', { id: 'second' }),
    ];
    const list = emptiesOf([entry({ ownershipStatus: 'finished', timesUsedUp: 2, finishedAt: '2026-12-26', openedOn: '2026-10-12' })], events);
    expect(list.map((e) => [e.nth, e.openedOn, e.usedUpOn, e.days, e.canPutBack])).toEqual([
      [2, '2026-10-12', '2026-12-26', 75, true],
      [1, '2026-08-15', '2026-10-03', 49, false],
    ]);
    expect(lastedByEvent(list)).toEqual(new Map([['second', '11 weeks'], ['first', '7 weeks']]));
    expect(usuallyLasts(list)).toBe(62);
  });
  test('bought again: the opening date is the new one’s, not the empty’s', () => {
    const [one] = emptiesOf([entry({ timesUsedUp: 1, finishedAt: '2026-12-01', openedOn: '2026-12-10' })], []);
    expect(one).toMatchObject({ nth: 1, openedOn: null, usedUpOn: '2026-12-01', days: null, canPutBack: false });
  });
  test('two entries of one product count together, and one archived later still counts', () => {
    const list = emptiesOf(
      [
        entry({ ownershipStatus: 'finished', timesUsedUp: 1, finishedAt: '2026-12-20' }),
        entry({ id: 'b', timesUsedUp: 1, finishedAt: '2026-11-01', archivedAt: '2026-12-01T00:00:00Z' }),
        entry({ id: 'c', catalogueVariantId: 'other', name: 'Toner', ownershipStatus: 'finished', timesUsedUp: 1, finishedAt: null }),
      ],
      [],
    );
    expect(list.map((e) => [e.entry.id, e.nth])).toEqual([['a', 2], ['b', 1], ['c', 1]]);
    expect(emptiesByMonth(list).map((m) => [m.month, m.items.length])).toEqual([['2026-12', 1], ['2026-11', 1], ['', 1]]);
  });
});

test('how long, and which one, in words', () => {
  expect([1, 9, 49, 75, 240].map(lastedLabel)).toEqual(['1 day', '9 days', '7 weeks', '11 weeks', '8 months']);
  expect([1, 2, 3, 4, 11, 12, 21].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '21st']);
  expect(usuallyLasts([{ days: null }])).toBeNull();
});
