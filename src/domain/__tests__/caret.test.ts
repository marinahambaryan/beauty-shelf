import { caretShare } from '../caret';

test('how far down the cursor is', () => {
  expect(caretShare('', 0)).toBe(1);
  expect(caretShare('a\nb\nc\nd', 7)).toBe(1);
  expect(caretShare('a\nb\nc\nd', 0)).toBe(0.25);
  expect(caretShare('a\nb\nc\nd', 3)).toBe(0.5);
  expect(caretShare('x'.repeat(360), 180)).toBe(0.5);
});
