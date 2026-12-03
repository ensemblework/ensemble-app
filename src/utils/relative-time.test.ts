import { relativeTime } from './relative-time';

const now = new Date('2026-12-04T12:00:00Z');

test.each([
  ['2026-12-04T11:59:30Z', 'now'],
  ['2026-12-04T11:55:00Z', '5m'],
  ['2026-12-04T11:00:00Z', '1h'],
  ['2026-12-01T12:00:00Z', '3d'],
  ['2026-11-26T12:00:00Z', 'Nov 26'],
])('%s → %s', (iso, expected) => {
  expect(relativeTime(iso, now)).toBe(expected);
});
