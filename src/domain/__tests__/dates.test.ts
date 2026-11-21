import { daysAgo, daysAgoISO, monthGrid, whenLabel } from '../dates';

const now = new Date(2026, 10, 22); // 22 Nov 2026

describe('about when (D67)', () => {
  test('days ago both ways', () => {
    expect(daysAgoISO(0, now)).toBe('2026-11-22');
    expect(daysAgoISO(14, now)).toBe('2026-11-08');
    expect(daysAgo('2026-11-08', now)).toBe(14);
    expect(daysAgo('2026-11-23', now)).toBe(-1);
  });
  test('labels', () => {
    expect(whenLabel('2026-11-22', now)).toBe('Today');
    expect(whenLabel('2026-11-21', now)).toBe('Yesterday');
    expect(whenLabel('2026-11-09', now)).toMatch(/9 Nov 2026/);
  });
  test('a month starts on its weekday, Monday first', () => {
    const nov = monthGrid(2026, 10);
    expect(nov[0]).toEqual([null, null, null, null, null, null, '2026-11-01']); // a Sunday
    expect(nov.flat().filter(Boolean)).toHaveLength(30);
    expect(nov.every((r) => r.length === 7)).toBe(true);
  });
});
