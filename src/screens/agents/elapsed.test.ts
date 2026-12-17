import { formatElapsed } from './elapsed';

test('elapsed time reads as a clock', () => {
  expect(formatElapsed(0)).toBe('0:00');
  expect(formatElapsed(42_000)).toBe('0:42');
  expect(formatElapsed(12 * 60_000 + 5_000)).toBe('12:05');
  expect(formatElapsed(3_600_000 + 2 * 60_000 + 10_000)).toBe('1:02:10');
});
