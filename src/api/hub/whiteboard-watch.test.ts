import { ASK_AGAIN_MS, BoardWatch, forgetOpenBoardsForTests, fullBoardLine, RENEW_MS, type WatchAnswer } from './whiteboard-watch';

type Call = { open: boolean; edit: boolean };

/** Timers the test runs by hand, and a server that answers each watch when told. */
function harness(options: { editing?: boolean; wantsEdit?: boolean } = {}) {
  let next = 0;
  let clock = 0;
  const pending = new Map<number, { run: () => void; ms: number }>();
  const calls: Call[] = [];
  const replies: { call: Call; resolve: (answer: WatchAnswer) => void; reject: (error: Error) => void }[] = [];
  const answer = (editing: boolean): WatchAnswer => ({ editing, limit: 5, renewMs: RENEW_MS, people: editing ? [{ accountId: 'me', name: 'Me', editing: true }] : [] });
  const watch = new BoardWatch({
    boardId: 'b1',
    wantsEdit: options.wantsEdit ?? true,
    post: (body) => {
      calls.push(body);
      return new Promise<WatchAnswer>((resolve, reject) => replies.push({ call: body, resolve, reject }));
    },
    timers: {
      set: (run, ms) => {
        next += 1;
        pending.set(next, { run, ms });
        return next;
      },
      clear: (handle) => void pending.delete(handle as number),
    },
    now: () => clock,
  });
  const settle = async () => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  };
  return {
    watch,
    calls,
    replies,
    answer,
    settle,
    delays: () => [...pending.values()].map((entry) => entry.ms),
    tick: (ms: number) => {
      clock += ms;
      for (const [id, entry] of [...pending]) {
        pending.delete(id);
        entry.run();
      }
    },
    reply: async (editing = options.editing ?? true) => {
      const first = replies.shift();
      first?.resolve(answer(editing));
      await settle();
    },
  };
}

beforeEach(() => forgetOpenBoardsForTests());

test('opens at once asking to edit, holds the place, and renews every renewMs', async () => {
  const h = harness();
  h.watch.start();
  await h.settle();
  expect(h.calls).toEqual([{ open: true, edit: true }]);
  await h.reply(true);
  expect(h.watch.getState()).toEqual({ joined: true, editing: true, limit: 5, drawing: 1 });
  expect(h.delays()).toEqual([RENEW_MS]);
  h.tick(RENEW_MS);
  await h.settle();
  expect(h.calls).toHaveLength(2);
});

test('a full board is known, and an archived one asks to watch only', async () => {
  const h = harness({ editing: false });
  h.watch.start();
  await h.settle();
  await h.reply(false);
  expect(h.watch.getState()).toMatchObject({ joined: true, editing: false });
  expect(fullBoardLine(h.watch.getState())).toBe('5 people are drawing on this whiteboard. You can draw once one of them leaves.');
  const viewer = harness({ wantsEdit: false });
  viewer.watch.start();
  await viewer.settle();
  expect(viewer.calls).toEqual([{ open: true, edit: false }]);
});

test('the leave waits for a renewal on its way and goes after it; the place is given up here at once', async () => {
  const h = harness();
  h.watch.start();
  await h.settle();
  await h.reply(true);
  h.tick(RENEW_MS);
  await h.settle();
  // A renewal is on its way when the screen stops: the leave is sent once it settles, never before it.
  h.watch.stop();
  expect(h.watch.getState().editing).toBe(false);
  expect(h.calls.map((call) => call.open)).toEqual([true, true]);
  await h.reply(true);
  expect(h.calls.map((call) => call.open)).toEqual([true, true, false]);
  expect(h.delays()).toEqual([]);
  // The renewal's late answer does not hand the place back to a stopped screen.
  expect(h.watch.getState().editing).toBe(false);
});

test('a refused save asks for a place again, at most every ASK_AGAIN_MS', async () => {
  const h = harness();
  h.watch.start();
  await h.settle();
  await h.reply(true);
  h.watch.askAgain();
  await h.settle();
  h.watch.askAgain();
  await h.settle();
  expect(h.calls).toHaveLength(2);
  h.tick(ASK_AGAIN_MS);
  await h.reply(true);
  h.watch.askAgain();
  await h.settle();
  expect(h.calls.length).toBeGreaterThanOrEqual(3);
});

test('offline, the screen counts as drawing (the outbox keeps its marks) and asks again at the next renewal', async () => {
  const h = harness();
  h.watch.start();
  await h.settle();
  h.replies.shift()?.reject(new Error('offline'));
  await h.settle();
  expect(h.watch.getState()).toMatchObject({ joined: true, editing: true });
  expect(h.delays()).toEqual([RENEW_MS]);
});

test('two screens of one board in one launch: only the last to close leaves', async () => {
  const a = harness();
  const b = harness();
  a.watch.start();
  b.watch.start();
  await a.settle();
  a.watch.stop();
  await a.settle();
  expect(a.calls.some((call) => !call.open)).toBe(false);
  b.watch.stop();
  await b.reply(true);
  expect(b.calls.some((call) => !call.open)).toBe(true);
});
