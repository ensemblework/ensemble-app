import { isLooking, newPresenceClient, orderedSender, PRESENCE_CLIENT, presenceLoop, WATCH_RENEW_MS } from './presence';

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

test('the background close skips the line', () => {
  const sent: [boolean, boolean][] = [];
  const loop = presenceLoop((open, now) => sent.push([open, now]));
  loop.look(true);
  loop.look(false, true);
  expect(sent).toEqual([
    [true, false],
    [false, true],
  ]);
});

test('one launch, one client id the server takes', () => {
  expect(PRESENCE_CLIENT).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
  expect(newPresenceClient(() => 0)).toBe('phone-aaaaaaaaaaaaaaaa');
  expect(newPresenceClient()).not.toBe(newPresenceClient());
});

describe('marks for a conversation reach the server in order', () => {
  beforeEach(() => jest.useRealTimers());

  function deferredPost() {
    const calls: { key: string; open: boolean; done: () => void; fail: () => void }[] = [];
    const post = (key: string, open: boolean) =>
      new Promise<void>((resolve, reject) => {
        calls.push({ key, open, done: resolve, fail: () => reject(new Error('down')) });
      });
    return { calls, post };
  }
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  test('each waits for the one before, failed or not', async () => {
    const { calls, post } = deferredPost();
    const send = orderedSender(post);
    send('room-1', true);
    send('room-1', false);
    send('room-1', true);
    await flush();
    expect(calls.map((call) => call.open)).toEqual([true]);
    calls[0]!.fail();
    await flush();
    expect(calls.map((call) => call.open)).toEqual([true, false]);
    calls[1]!.done();
    await flush();
    expect(calls.map((call) => call.open)).toEqual([true, false, true]);
  });

  test('another conversation does not wait, and the background close goes at once', async () => {
    const { calls, post } = deferredPost();
    const send = orderedSender(post);
    send('room-1', true);
    send('thread-1', true);
    send('room-1', false, true);
    // The background close is on its way before anything queued.
    expect(calls.map((call) => `${call.key} ${call.open}`)).toEqual(['room-1 false']);
    await flush();
    expect(calls.map((call) => `${call.key} ${call.open}`)).toEqual(['room-1 false', 'room-1 true', 'thread-1 true']);
  });
});
