import { BoardLive, FRAME_POINTS_MAX, LIVE_MS, LIVE_STROKE_POINTS_MAX, liveCursors, liveStrokes, POINTER_MS, STROKE_DONE_MS, STROKE_IDLE_MS, type DrawnStroke, type LiveApi } from './whiteboard-live';
import { BoardWatch, forgetOpenBoardsForTests, type BoardPerson, type WatchAnswer } from './whiteboard-watch';

// The web's tests for the same frames (ensemblework/ensemble, apps/hub-web/components/whiteboard/live.test.ts),
// against the phone's watch.

/** Timers run by hand: `advance(ms)` fires everything due, in order. */
function clock() {
  let now = 1_000;
  let seq = 0;
  const due = new Map<number, { at: number; run: () => void }>();
  const settle = async () => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  };
  return {
    now: () => now,
    settle,
    timers: {
      set: (run: () => void, ms: number) => {
        seq += 1;
        due.set(seq, { at: now + ms, run });
        return seq;
      },
      clear: (handle: unknown) => void due.delete(handle as number),
    },
    async advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const next = [...due.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        due.delete(next[0]);
        now = next[1].at;
        next[1].run();
        await settle();
      }
      now = end;
      await settle();
    },
  };
}

const person = (accountId: string, editing = true): BoardPerson => ({ accountId, name: accountId.toUpperCase(), initials: accountId[0]!.toUpperCase(), color: '#7048E8', editing });

type LiveCall = { client: string; stroke: { id: string; from: number; points: unknown[]; pressures?: number[]; done: boolean }; pointer?: { x: number; y: number } };

function setup(answer: Partial<WatchAnswer> = {}, override: Partial<LiveApi> = {}) {
  const time = clock();
  const calls = { watch: [] as { open: boolean; edit: boolean }[], pointer: [] as unknown[], live: [] as LiveCall[] };
  const watch = new BoardWatch({
    boardId: 'b1',
    wantsEdit: true,
    post: async (body) => {
      calls.watch.push(body);
      return { editing: true, limit: 5, screens: 2, renewMs: 15_000, people: [person('me'), person('eda')], ...answer };
    },
    timers: time.timers,
    now: time.now,
  });
  const api: LiveApi = {
    pointer: async (body) => void calls.pointer.push(body),
    live: async (body) => void calls.live.push(body as LiveCall),
    ...override,
  };
  const live = new BoardLive({ boardId: 'b1', client: 'c1', api, watch, timers: time.timers, now: time.now });
  live.setMe('me');
  const open = async () => {
    watch.start();
    live.start();
    await time.settle();
  };
  return { time, calls, watch, live, open };
}

const stroke = (points: [number, number][], id = 's1'): DrawnStroke => ({ id, x: 10, y: 20, points, pressures: points.map(() => 0.5), simulatePressure: false, strokeColor: '#1e1e1e', strokeWidth: 2, opacity: 100 });

beforeEach(() => forgetOpenBoardsForTests());

test('pointers go out at most every 80 ms with the latest position; a stroke in progress carries the pen instead', async () => {
  const { time, calls, live, open } = setup();
  await open();
  expect(live.sharing()).toBe(true);
  for (let x = 0; x < 5; x += 1) live.pointer({ x, y: 0, tool: 'pointer', down: false });
  await time.advance(POINTER_MS);
  expect(calls.pointer).toEqual([{ client: 'c1', pointer: { x: 4, y: 0, tool: 'pointer', down: false } }]);

  live.drawing(stroke([[0, 0], [1, 1]]));
  live.pointer({ x: 99, y: 99, tool: 'pointer', down: true });
  await time.advance(LIVE_MS);
  expect(calls.pointer).toHaveLength(1);
  expect(calls.live[0]?.stroke.points).toEqual([[0, 0], [1, 1]]);
  expect(calls.live[0]?.stroke.pressures).toEqual([0.5, 0.5]);
  // The pen's position, in scene units.
  expect(calls.live[0]?.pointer).toEqual({ x: 11, y: 21 });
  live.drawing(stroke([[0, 0], [1, 1], [2, 3], [4, 4]]));
  await time.advance(LIVE_MS);
  // Only the points since the last frame.
  expect([calls.live[1]?.stroke.from, calls.live[1]?.stroke.points]).toEqual([2, [[2, 3], [4, 4]]]);
  live.drawing(null);
  await time.advance(LIVE_MS);
  expect([calls.live.at(-1)?.stroke.done, calls.live.at(-1)?.stroke.points.length]).toEqual([true, 0]);
  expect(calls.live).toHaveLength(3);
});

test('a long stroke goes out in frames the server takes, never more than 600 points each', async () => {
  const { time, calls, live, open } = setup();
  await open();
  const points = Array.from({ length: FRAME_POINTS_MAX * 2 + 10 }, (_, index): [number, number] => [index, 0]);
  live.drawing(stroke(points));
  live.drawing(null);
  await time.advance(LIVE_MS * 5);
  expect(calls.live.map((call) => [call.stroke.from, call.stroke.points.length, call.stroke.done])).toEqual([
    [0, FRAME_POINTS_MAX, false],
    [FRAME_POINTS_MAX, FRAME_POINTS_MAX, false],
    [FRAME_POINTS_MAX * 2, 10, true],
  ]);
});

test('a person without a place sends nothing; a place given on the board’s notice lets them', async () => {
  const people = [person('a'), person('b'), person('c'), person('d'), person('e'), person('me', false)];
  const { time, calls, live, watch, open } = setup({ editing: false, people });
  await open();
  expect(watch.getState().editing).toBe(false);
  expect(live.sharing()).toBe(false);
  live.pointer({ x: 1, y: 1, tool: 'pointer', down: false });
  live.drawing(stroke([[0, 0], [1, 1]]));
  await time.advance(1_000);
  expect([calls.pointer.length, calls.live.length]).toEqual([0, 0]);
  // A place frees: the board's notice says so, and this screen may draw.
  live.frame('drawing.watchers', { kind: 'whiteboard', id: 'b1', limit: 5, screens: 6, people: [person('a'), person('b'), person('c'), person('d'), person('me')] });
  expect(watch.getState()).toMatchObject({ editing: true, screens: 6, drawing: 5 });
  live.pointer({ x: 2, y: 2, tool: 'pointer', down: false });
  await time.advance(POINTER_MS);
  expect(calls.pointer).toHaveLength(1);
});

test('other people’s strokes build up frame by frame, leave when their element arrives, and go if the sender goes quiet', async () => {
  const { time, live, open } = setup();
  await open();
  const frame = (from: number, points: [number, number][], done = false, client = 'eda-1') =>
    live.frame('drawing.live', {
      kind: 'whiteboard',
      id: 'b1',
      accountId: 'eda',
      client,
      stroke: { id: 'e1', from, x: 5, y: 6, points, pressures: points.map(() => 0.4), simulatePressure: false, strokeColor: '#e03131', strokeWidth: 2, opacity: 100, done },
      pointer: { x: 9, y: 9 },
    });
  frame(0, [[0, 0], [1, 1]]);
  frame(2, [[2, 2]]);
  const [built] = live.getState().strokes;
  expect(built?.element.points).toEqual([[0, 0], [1, 1], [2, 2]]);
  expect(built?.element.pressures).toEqual([0.4, 0.4, 0.4]);
  expect(built?.element.simulatePressure).toBe(false);
  expect(live.getState().pointers.get('eda:eda-1')).toEqual({ accountId: 'eda', x: 9, y: 9, tool: 'pointer', down: true, at: time.now() });
  // Other boards' frames and this screen's own are ignored.
  live.frame('drawing.live', { kind: 'whiteboard', id: 'other-board', accountId: 'eda', client: 'eda-1', stroke: { id: 'zz', from: 0, points: [[0, 0]] } });
  live.frame('drawing.live', { kind: 'whiteboard', id: 'b1', accountId: 'me', client: 'c1', stroke: { id: 'mine', from: 0, points: [[0, 0]] } });
  expect(live.getState().strokes).toHaveLength(1);
  live.arrived([{ id: 'unrelated' }]);
  expect(live.getState().strokes).toHaveLength(1);
  // The finished element replaces the stroke in progress.
  live.arrived([{ id: 'e1' }]);
  expect(live.getState().strokes).toHaveLength(0);

  frame(0, [[0, 0]]);
  await time.advance(STROKE_IDLE_MS + 1_000);
  // A sender gone quiet leaves no stroke behind.
  expect(live.getState().strokes).toHaveLength(0);
  frame(0, [[0, 0]], true);
  await time.advance(STROKE_IDLE_MS + 500);
  // A finished stroke waits a little longer for its element.
  expect(live.getState().strokes).toHaveLength(1);
  await time.advance(STROKE_DONE_MS);
  expect(live.getState().strokes).toHaveLength(0);
});

test('people who leave take their pointer and strokes with them; a refused frame asks for a place again', async () => {
  let refuse = false;
  const { time, calls, live, open } = setup(
    {},
    {
      pointer: async () => {
        if (refuse) throw Object.assign(new Error('Not watching'), { status: 409 });
      },
    },
  );
  await open();
  live.frame('drawing.pointer', { kind: 'whiteboard', id: 'b1', accountId: 'eda', client: 'e', x: 1, y: 2, tool: 'laser', down: false });
  live.frame('drawing.live', { kind: 'whiteboard', id: 'b1', accountId: 'eda', client: 'e', stroke: { id: 's', from: 0, x: 0, y: 0, points: [[0, 0]], simulatePressure: true, strokeColor: '#1e1e1e', strokeWidth: 2, opacity: 100, done: false } });
  expect(live.getState().pointers.get('eda:e')?.tool).toBe('laser');
  expect(live.getState().strokes).toHaveLength(1);
  live.frame('drawing.watchers', { kind: 'whiteboard', id: 'b1', limit: 5, screens: 2, people: [person('me'), person('eda', false)] });
  expect(live.getState().pointers.size).toBe(0);
  expect(live.getState().strokes).toHaveLength(0);
  refuse = true;
  live.pointer({ x: 1, y: 1, tool: 'pointer', down: false });
  await time.advance(POINTER_MS);
  // A 409 renews the watch at once.
  expect(calls.watch).toHaveLength(2);
});

test('alone on the board nothing goes out; someone arriving mid-stroke gets the whole stroke', async () => {
  const { time, calls, live, open } = setup({ screens: 1, people: [person('me')] });
  await open();
  expect(live.sharing()).toBe(false);
  live.pointer({ x: 1, y: 1, tool: 'pointer', down: false });
  live.drawing(stroke([[0, 0], [1, 1]]));
  await time.advance(LIVE_MS * 3);
  expect([calls.pointer.length, calls.live.length]).toEqual([0, 0]);
  // Another screen opens the board (the watchers frame says how many screens there are).
  live.frame('drawing.watchers', { kind: 'whiteboard', id: 'b1', limit: 5, screens: 2, people: [person('me'), person('eda')] });
  expect(live.sharing()).toBe(true);
  live.drawing(stroke([[0, 0], [1, 1], [2, 2]]));
  await time.advance(LIVE_MS);
  // From the first point.
  expect([calls.live[0]?.stroke.from, calls.live[0]?.stroke.points.length]).toEqual([0, 3]);
});

test('frames that do not follow on are dropped, strokes stop growing at the cap, and two screens’ strokes never mix', async () => {
  const { live, open } = setup();
  await open();
  const frame = (client: string, from: number, count: number) =>
    live.frame('drawing.live', {
      kind: 'whiteboard',
      id: 'b1',
      accountId: 'eda',
      client,
      stroke: { id: 's', from, x: 0, y: 0, points: Array.from({ length: count }, (_, index): [number, number] => [from + index, 0]), simulatePressure: true, strokeColor: '#1e1e1e', strokeWidth: 2, opacity: 100, done: false },
    });
  frame('tab-a', 0, 2);
  frame('tab-a', 5, 2);
  // A frame from past what is here is dropped.
  expect(live.getState().strokes[0]?.element.points).toHaveLength(2);
  frame('tab-b', 3, 1);
  // A stroke joined midway waits for its element.
  expect(live.getState().strokes).toHaveLength(1);
  frame('tab-b', 0, 1);
  // The same stroke id from two screens is two strokes.
  expect(live.getState().strokes.map((item) => [item.key, item.element.points.length])).toEqual([
    ['eda:tab-a:s', 2],
    ['eda:tab-b:s', 1],
  ]);
  for (let from = 2; from < LIVE_STROKE_POINTS_MAX + 1_000; from += 500) frame('tab-a', from, 500);
  expect(live.getState().strokes.find((item) => item.key === 'eda:tab-a:s')?.element.points).toHaveLength(LIVE_STROKE_POINTS_MAX);
});

test('a frame refused because the session ended stops this screen’s frames, with no renewal storm', async () => {
  const { time, calls, live, open } = setup({}, { pointer: () => Promise.reject(Object.assign(new Error('Sign in'), { status: 401 })) });
  await open();
  live.pointer({ x: 1, y: 1, tool: 'pointer', down: false });
  await time.advance(POINTER_MS);
  expect(live.getState().signedOut).toBe(true);
  expect(live.sharing()).toBe(false);
  live.drawing(stroke([[0, 0], [1, 1]]));
  live.pointer({ x: 2, y: 2, tool: 'pointer', down: false });
  await time.advance(LIVE_MS * 3);
  expect([calls.live.length, calls.watch.length]).toEqual([0, 1]);
});

test('a screen that goes away sends nothing more and forgets what others were doing until it is back', async () => {
  const { time, calls, live, watch, open } = setup();
  await open();
  live.frame('drawing.pointer', { kind: 'whiteboard', id: 'b1', accountId: 'eda', client: 'e', x: 1, y: 2, tool: 'pointer', down: false });
  live.drawing(stroke([[0, 0]]));
  live.stop();
  watch.stop();
  expect(live.getState().pointers.size).toBe(0);
  await time.advance(LIVE_MS * 3);
  expect(calls.live).toHaveLength(0);
  // Frames for a board no longer in front are not taken.
  live.frame('drawing.pointer', { kind: 'whiteboard', id: 'b1', accountId: 'eda', client: 'e', x: 1, y: 2, tool: 'pointer', down: false });
  expect(live.getState().pointers.size).toBe(0);
  await open();
  live.frame('drawing.pointer', { kind: 'whiteboard', id: 'b1', accountId: 'eda', client: 'e', x: 3, y: 4, tool: 'pointer', down: true });
  expect(live.getState().pointers.get('eda:e')).toMatchObject({ x: 3, y: 4, down: true });
});

test('the canvas gets other people’s cursors with their name and colour, never this person’s own', () => {
  const pointers = new Map([
    ['eda:e', { accountId: 'eda', x: 1, y: 2, tool: 'pointer' as const, down: false, at: 0 }],
    ['me:web', { accountId: 'me', x: 5, y: 5, tool: 'pointer' as const, down: false, at: 0 }],
    ['gone:g', { accountId: 'gone', x: 0, y: 0, tool: 'pointer' as const, down: false, at: 0 }],
    ['old:o', { accountId: 'old', x: 7, y: 8, tool: 'pointer' as const, down: true, at: 0 }],
  ]);
  const people = [person('eda'), person('me'), person('gone', false), { accountId: 'old', name: 'Old Server', editing: true }];
  expect(liveCursors(pointers, people, 'me')).toEqual([
    { key: 'eda:e', x: 1, y: 2, name: 'EDA', color: '#7048E8', down: false },
    { key: 'old:o', x: 7, y: 8, name: 'Old Server', color: '#868e96', down: true },
  ]);
  const element = { id: 's', x: 0, y: 0, points: [[0, 0]] as [number, number][], pressures: [], simulatePressure: true, strokeColor: '#1e1e1e', strokeWidth: 2, opacity: 100 };
  expect(liveStrokes([{ key: 'k', accountId: 'eda', element, done: false, at: 5 }])).toEqual([{ key: 'k', element }]);
});
