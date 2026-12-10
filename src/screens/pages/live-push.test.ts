import { act, renderHook } from '@testing-library/react-native';

import type { LiveState } from '@/api/hub/whiteboard-live';
import type { BoardPerson, WatchState } from '@/api/hub/whiteboard-watch';
import { applyLiveUpdate, NO_LIVE, sameStroke, type CanvasStroke, type LiveShown, type LiveUpdate } from '@/dom/whiteboard/live-ink';

import { LIVE_PUSH_MS, LivePush, useLivePush } from './live-push';

const element = (count: number, id = 's') => ({
  id,
  x: 5,
  y: 6,
  points: Array.from({ length: count }, (_, index): [number, number] => [index, index * 2]),
  pressures: Array.from({ length: count }, () => 0.5),
  simulatePressure: false,
  strokeColor: '#e03131',
  strokeWidth: 2,
  opacity: 100,
});
const stroke = (key: string, count: number): CanvasStroke => ({ key, element: element(count, key) });
const cursor = { key: 'eda:e', x: 1, y: 2, name: 'Eda', color: '#2F9E44', down: false };
/** As the canvas gets it on a phone or iPad: through the bridge, as JSON. */
const bridged = (update: LiveUpdate): LiveUpdate => JSON.parse(JSON.stringify(update)) as LiveUpdate;

test('a push carries only what changed: a stroke whole the first time, then its new points; strokes gone; cursors when they moved', () => {
  const push = new LivePush();
  const first = push.diff([stroke('a', 3)], [cursor]);
  expect(first).toEqual({ strokes: [{ key: 'a', from: 0, element: element(3, 'a') }], gone: [], cursors: [cursor] });
  expect(push.diff([stroke('a', 3)], [cursor])).toBeNull();
  const grown = push.diff([stroke('a', 5), stroke('b', 1)], [cursor]);
  expect(grown?.strokes.map((part) => [part.key, part.from, part.element.points, part.element.pressures])).toEqual([
    ['a', 3, [[3, 6], [4, 8]], [0.5, 0.5]],
    ['b', 0, [[0, 0]], [0.5]],
  ]);
  expect(grown?.cursors).toBeNull();
  expect(push.diff([stroke('b', 1)], [])).toEqual({ strokes: [], gone: ['a'], cursors: [] });
  push.reset();
  expect(push.diff([stroke('b', 1)], [])?.strokes[0]?.from).toBe(0);
});

test('through the bridge the canvas builds the same strokes, and a stroke no frame touched keeps its object and its outline', () => {
  const push = new LivePush();
  let shown: LiveShown = NO_LIVE;
  shown = applyLiveUpdate(shown, bridged(push.diff([stroke('a', 3), stroke('b', 2)], [cursor])!));
  const b = shown.strokes.find((item) => item.key === 'b');
  shown = applyLiveUpdate(shown, bridged(push.diff([stroke('a', 6), stroke('b', 2)], [cursor])!));
  expect(shown.strokes.find((item) => item.key === 'a')?.element).toEqual(element(6, 'a'));
  expect(shown.strokes.find((item) => item.key === 'b')).toBe(b);
  expect(shown.cursors).toEqual([cursor]);
  // A copy that came through the bridge with nothing new counts as the same stroke (the memo's comparator).
  expect(sameStroke(element(6, 'a'), JSON.parse(JSON.stringify(element(6, 'a'))))).toBe(true);
  expect(sameStroke(element(6, 'a'), element(7, 'a'))).toBe(false);
  // A part that does not follow on waits for a whole copy; strokes gone leave.
  const skipped = applyLiveUpdate(shown, { strokes: [{ key: 'a', from: 9, element: element(1, 'a') }], gone: ['b'], cursors: [] });
  expect(skipped.strokes.map((item) => [item.key, item.element.points.length])).toEqual([['a', 6]]);
  expect(applyLiveUpdate(skipped, { strokes: [], gone: ['a'], cursors: [] })).toBe(NO_LIVE);
});

/** A store as the hook sees BoardLive or BoardWatch: a state and listeners. */
function store<T>(state: T) {
  const listeners = new Set<() => void>();
  return {
    state,
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(next: T) {
      state = next;
      this.state = next;
      for (const listener of listeners) listener();
    },
  };
}

describe('the screen’s push', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const people: BoardPerson[] = [
    { accountId: 'me', name: 'Me', editing: true },
    { accountId: 'eda', name: 'Eda', color: '#2F9E44', editing: true },
  ];
  const liveState = (count: number): LiveState => ({
    pointers: new Map([['eda:e', { accountId: 'eda', x: 1, y: 2, tool: 'pointer', down: false, at: 0 }]]),
    strokes: [{ key: 'eda:e:s', accountId: 'eda', element: element(count, 's'), done: false, at: 0 }],
    signedOut: false,
  });
  const watchState: WatchState = { joined: true, editing: true, limit: 5, drawing: 2, screens: 2, people };

  test('waits for the canvas to be ready, then sends what is on the board at once, and only what changed after', async () => {
    const live = store(liveState(2));
    const watch = store(watchState);
    const sent: LiveUpdate[] = [];
    const send = (update: LiveUpdate) => {
      sent.push(update);
      return true;
    };
    const { rerender } = await renderHook((props: { ready: boolean; epoch: number }) => useLivePush({ ...props, live, watch, me: 'me', send }), { initialProps: { ready: false, epoch: 0 } });
    // Frames keep coming while the web view starts: nothing is sent, since its handle does not exist yet.
    await act(async () => {
      live.set(liveState(3));
      jest.advanceTimersByTime(LIVE_PUSH_MS * 5);
    });
    expect(sent).toHaveLength(0);
    await rerender({ ready: true, epoch: 0 });
    await act(async () => {
      jest.advanceTimersByTime(LIVE_PUSH_MS);
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.strokes.map((part) => [part.key, part.from, part.element.points.length])).toEqual([['eda:e:s', 0, 3]]);
    expect(sent[0]?.cursors?.map((item) => [item.name, item.color])).toEqual([['Eda', '#2F9E44']]);
    // Many frames inside one wait make one push, with the points since the last.
    await act(async () => {
      live.set(liveState(4));
      live.set(liveState(6));
      jest.advanceTimersByTime(LIVE_PUSH_MS);
    });
    expect(sent).toHaveLength(2);
    expect(sent[1]?.strokes.map((part) => [part.from, part.element.points.length])).toEqual([[3, 3]]);
    // The web view was reloaded: everything goes again.
    await rerender({ ready: true, epoch: 1 });
    await act(async () => {
      jest.advanceTimersByTime(LIVE_PUSH_MS);
    });
    expect(sent[2]?.strokes.map((part) => [part.from, part.element.points.length])).toEqual([[0, 6]]);
  });

  test('an update the canvas did not take is sent whole next time', async () => {
    const live = store(liveState(2));
    const watch = store(watchState);
    const sent: LiveUpdate[] = [];
    let takes = false;
    const send = (update: LiveUpdate) => {
      sent.push(update);
      return takes;
    };
    await renderHook(() => useLivePush({ ready: true, epoch: 0, live, watch, me: 'me', send }));
    await act(async () => {
      jest.advanceTimersByTime(LIVE_PUSH_MS);
    });
    takes = true;
    await act(async () => {
      live.set(liveState(3));
      jest.advanceTimersByTime(LIVE_PUSH_MS);
    });
    expect(sent.map((update) => update.strokes[0]?.from)).toEqual([0, 0]);
  });
});
