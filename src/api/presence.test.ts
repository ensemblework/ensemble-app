import { isLooking, presenceLoop, WATCH_RENEW_MS } from './presence';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('looking says open at once and every 15 s', () => {
  const sent: boolean[] = [];
  const loop = presenceLoop((open) => sent.push(open));
  loop.look(true);
  expect(sent).toEqual([true]);
  jest.advanceTimersByTime(WATCH_RENEW_MS - 1);
  expect(sent).toEqual([true]);
  jest.advanceTimersByTime(1);
  expect(sent).toEqual([true, true]);
  jest.advanceTimersByTime(WATCH_RENEW_MS * 2);
  expect(sent).toEqual([true, true, true, true]);
  expect(WATCH_RENEW_MS).toBe(15_000);
});

test('stopping says closed once and renews no more', () => {
  const sent: boolean[] = [];
  const loop = presenceLoop((open) => sent.push(open));
  loop.look(true);
  loop.look(false);
  expect(sent).toEqual([true, false]);
  expect(loop.looking).toBe(false);
  jest.advanceTimersByTime(WATCH_RENEW_MS * 3);
  expect(sent).toEqual([true, false]);
  // Closed already: nothing more to say.
  loop.look(false);
  expect(sent).toEqual([true, false]);
});

test('saying the same thing twice sends nothing, and coming back starts again', () => {
  const sent: boolean[] = [];
  const loop = presenceLoop((open) => sent.push(open));
  loop.look(false);
  expect(sent).toEqual([]);
  loop.look(true);
  loop.look(true);
  expect(sent).toEqual([true]);
  loop.look(false);
  loop.look(true);
  expect(sent).toEqual([true, false, true]);
  jest.advanceTimersByTime(WATCH_RENEW_MS);
  expect(sent).toEqual([true, false, true, true]);
});

test('only an active app is looking', () => {
  expect(isLooking('active')).toBe(true);
  expect(isLooking('inactive')).toBe(false);
  expect(isLooking('background')).toBe(false);
});
