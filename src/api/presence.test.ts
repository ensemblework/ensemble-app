import { isLooking, newPresenceClient, orderedSender, PRESENCE_CLIENT, presenceLoop, WATCH_RENEW_MS, WATCH_TIMEOUT_MS } from './presence';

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

test('leaving the front, the close skips the line', () => {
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

  type Call = { key: string; open: boolean; signal: AbortSignal; done: () => void; fail: () => void };
  const everyCall: Call[] = [];
  // Every request answered, so no give-up timer outlives its test.
  afterEach(async () => {
    for (let round = 0; round < 5; round += 1) {
      for (const call of everyCall.splice(0)) call.done();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });

  /** A server that answers when told to, and gives up a request when it is aborted. */
  function deferredPost() {
    const calls: Call[] = [];
    const post = (key: string, open: boolean, signal: AbortSignal) =>
      new Promise<void>((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')));
        const call = { key, open, signal, done: resolve, fail: () => reject(new Error('down')) };
        calls.push(call);
        everyCall.push(call);
      });
    return { calls, post };
  }
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  const said = (calls: Call[]) => calls.map((call) => `${call.key} ${call.open ? 'open' : 'close'}`);

  test('each waits for the one before, failed or not', async () => {
    const { calls, post } = deferredPost();
    const send = orderedSender(post);
    send('room-1', true);
    send('room-1', false);
    send('room-1', true);
    await flush();
    expect(said(calls)).toEqual(['room-1 open']);
    calls[0]!.fail();
    await flush();
    expect(said(calls)).toEqual(['room-1 open', 'room-1 close']);
    calls[1]!.done();
    await flush();
    expect(said(calls)).toEqual(['room-1 open', 'room-1 close', 'room-1 open']);
  });

  test('a stalled request is given up, so the next one still goes', async () => {
    const { calls, post } = deferredPost();
    const send = orderedSender(post, 20);
    send('room-1', true);
    send('room-1', false);
    await flush();
    expect(said(calls)).toEqual(['room-1 open']);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(calls[0]!.signal.aborted).toBe(true);
    expect(said(calls)).toEqual(['room-1 open', 'room-1 close']);
    expect(WATCH_TIMEOUT_MS).toBe(10_000);
  });

  test('leaving the front: opens still waiting are dropped, the one on its way stopped, and the close goes next', async () => {
    const { calls, post } = deferredPost();
    const send = orderedSender(post);
    send('room-1', true);
    await flush();
    // A renewal waits behind the open on its way.
    send('room-1', true);
    send('room-1', false, true);
    expect(calls[0]!.signal.aborted).toBe(true);
    await flush();
    await flush();
    // The renewal is dropped; the close goes once, as soon as the stopped open settled.
    expect(said(calls)).toEqual(['room-1 open', 'room-1 close']);
  });

  test('a quick return waits for the close, so the two never race', async () => {
    const { calls, post } = deferredPost();
    const send = orderedSender(post);
    // Control Centre pulled down and back up: the close, then at once the open.
    send('room-1', false, true);
    send('room-1', true);
    await flush();
    expect(said(calls)).toEqual(['room-1 close']);
    calls[0]!.done();
    await flush();
    expect(said(calls)).toEqual(['room-1 close', 'room-1 open']);
  });

  test('the close is still given up after the cap, so the line goes on', async () => {
    const { calls, post } = deferredPost();
    const send = orderedSender(post, 20);
    send('room-1', false, true);
    send('room-1', true);
    await flush();
    expect(said(calls)).toEqual(['room-1 close']);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(calls[0]!.signal.aborted).toBe(true);
    expect(said(calls)).toEqual(['room-1 close', 'room-1 open']);
  });

  test('another conversation does not wait', async () => {
    const { calls, post } = deferredPost();
    const send = orderedSender(post);
    send('room-1', true);
    send('thread-1', true);
    await flush();
    expect(said(calls)).toEqual(['room-1 open', 'thread-1 open']);
  });

  test('a close at once with nothing on its way is said once', async () => {
    const { calls, post } = deferredPost();
    const send = orderedSender(post);
    send('room-1', false, true);
    await flush();
    expect(said(calls)).toEqual(['room-1 close']);
  });
});
