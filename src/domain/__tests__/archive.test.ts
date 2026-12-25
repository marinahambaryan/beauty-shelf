import { archivedTitle, archiveLine } from '../archive';

const now = new Date('2026-12-25T10:00:00');
const base = { archiveReason: null, archivedAt: '2026-12-25T09:00:00', archiveNote: null, lentTo: null };

test('a list says it was archived, and when', () => {
  expect(archiveLine(base, now)).toBe('Archived · today');
});

test('under the ARCHIVED heading, no reason leaves just the date', () => {
  expect(archivedTitle(base, now)).toBe('Today');
  expect(archivedTitle({ ...base, archiveReason: 'lent', lentTo: 'Ani' }, now)).toBe('Lent to Ani · today');
});

test('something expired says the date is when you archived it', () => {
  expect(archivedTitle({ ...base, archiveReason: 'expired' }, now)).toBe('Expired · archived today');
});
