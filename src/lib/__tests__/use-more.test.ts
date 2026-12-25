import { nearEnd, tooShort } from '../use-more';

const at = (y: number, x = 0) => ({
  contentOffset: { x, y },
  contentSize: { width: 4000, height: 6000 },
  layoutMeasurement: { width: 400, height: 800 },
});

test('more is drawn two screens before the end, not at the top', () => {
  expect(nearEnd(at(0))).toBe(false);
  expect(nearEnd(at(3500))).toBe(false);
  expect(nearEnd(at(3700))).toBe(true);
  // iPhone lets you pull past the end.
  expect(nearEnd(at(5300))).toBe(true);
});
test('a strip counts sideways', () => {
  expect(nearEnd(at(5300, 0), true)).toBe(false);
  expect(nearEnd(at(0, 2900), true)).toBe(true);
});
test('a list that leaves nothing to scroll draws more by itself', () => {
  expect(tooShort(700, 956)).toBe(true);
  expect(tooShort(1000, 956)).toBe(true);
  expect(tooShort(1600, 956)).toBe(false);
});
