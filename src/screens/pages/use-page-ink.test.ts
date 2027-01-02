import { act, renderHook } from '@testing-library/react-native';
import type { RefObject } from 'react';
import { AppState } from 'react-native';

import type { PageEditorHandle, PageInkLoad, PageInkState } from '@/dom/page-editor/commands';
import { setDeviceDrawingTools, useDeviceDrawingTools } from '@/stores/drawing-tools';

import { PALM_AFTER_PEN_MS } from '@/dom/ink-host/pen-input';

import { INK_RESEND_MS, INK_SEND_TRIES, inkFrameId, inkModeFor, inkParts, inkTargetFor, usePageInk, wholeInkOnReady } from './use-page-ink';

let mockDrawings = true;
jest.mock('@/api/hub/shell', () => ({ useModuleOn: () => mockDrawings }));

type Handlers = { onRemote?: (elements: unknown[]) => void; onReset?: (elements: unknown[]) => void; onRefused?: (refusals: { id: string; reason: string }[]) => void; lastInput?: () => string | undefined };
const mockFake = {
  target: null as unknown,
  handlers: null as Handlers | null,
  updates: [] as unknown[][],
  snapshot: { loaded: false, status: 'saved', reason: null as string | null, elements: [] as unknown[], background: 'none' },
  backgrounds: [] as string[],
  listeners: new Set<() => void>(),
};
const mockSync = {
  update: (elements: unknown[]) => mockFake.updates.push(elements),
  getSnapshot: () => mockFake.snapshot,
  setBackground: async (kind: string) => {
    mockFake.backgrounds.push(kind);
    mockFake.snapshot = { ...mockFake.snapshot, background: kind };
    for (const listener of mockFake.listeners) listener();
  },
  subscribe: (listener: () => void) => {
    mockFake.listeners.add(listener);
    return () => mockFake.listeners.delete(listener);
  },
};
// As the real hook does: a new sync each time the target comes back (drawings turned on again, the editor back).
let mockInstance: typeof mockSync | null = null;
jest.mock('./use-whiteboard-sync', () => ({
  useDrawingSyncInstance: (target: unknown, _scope: unknown, handlers: Handlers) => {
    mockFake.target = target;
    mockFake.handlers = handlers;
    if (!target) mockInstance = null;
    else mockInstance ??= { ...mockSync };
    return mockInstance;
  },
}));
const mockSnackbar: string[] = [];
jest.mock('./pages-snackbar', () => ({ showPagesSnackbar: (text: string) => mockSnackbar.push(text) }));
jest.mock('@/utils/haptics', () => ({ haptics: { error: () => undefined } }));

/** Time passing as on a device: React runs the effects a timer's update asks for before the next timer is due. */
async function elapse(ms: number) {
  for (let left = ms; left > 0; left -= 250) await act(async () => jest.advanceTimersByTime(Math.min(250, left)));
}

const stroke = (id: string, isDeleted = false) => ({ id, type: 'freedraw', version: 1, versionNonce: 1, isDeleted });

/**
 * The editor's handle as `EditorHost` gives it: every method name exists, and a call before the web view has
 * registered its handle goes nowhere (Expo's ref answers undefined until then).
 */
function handle() {
  const calls: [string, unknown][] = [];
  let registered = false;
  const ref: RefObject<PageEditorHandle | null> = {
    current: new Proxy({} as PageEditorHandle, {
      get: (_target, name) => (arg: unknown) => {
        if (registered) calls.push([String(name), arg]);
      },
    }),
  };
  return { ref, calls, register: () => (registered = true), loads: () => calls.filter(([name]) => name === 'inkLoad').map(([, load]) => load as PageInkLoad) };
}

function setLoaded(elements: unknown[]) {
  mockFake.snapshot = { ...mockFake.snapshot, loaded: true, elements };
  for (const listener of mockFake.listeners) listener();
}

beforeEach(() => {
  jest.useFakeTimers();
  mockInstance = null;
  mockDrawings = true;
  mockFake.updates = [];
  mockFake.snapshot = { loaded: false, status: 'saved', reason: null, elements: [], background: 'none' };
  mockFake.backgrounds = [];
  mockFake.listeners.clear();
  mockSnackbar.length = 0;
});
afterEach(() => {
  jest.useRealTimers();
  useDeviceDrawingTools.setState({ pencilOnly: true, penSeen: false });
});

const props = (editor: ReturnType<typeof handle>, extra: Partial<Parameters<typeof usePageInk>[0]> = {}) => ({ target: { kind: 'page' as const, id: 'p-1' }, editable: true, hasEditor: true, scope: 'acct', editor: editor.ref, ...extra });

test('the mode, target and canvas key as the web has them; the ink goes in parts, without tombstones', () => {
  expect(inkModeFor(true, false)).toBe('pen');
  expect(inkModeFor(true, true)).toBe('draw');
  expect(inkModeFor(false, true)).toBe('off');
  expect(inkTargetFor({ kind: 'task', id: 't-1' })).toEqual({ kind: 'task', id: 't-1' });
  expect(inkFrameId({ kind: 'page', id: 'p-1' })).toBe('page:p-1:0');
  // A project's page (its notes): the web's canvas key, and the drawings route for projects.
  expect(inkFrameId({ kind: 'project', id: 'pr-1' })).toBe('project:pr-1:0');
  expect(inkTargetFor({ kind: 'project', id: 'pr-1' })).toEqual({ kind: 'project', id: 'pr-1' });
  // A meeting's notes: the same, for meetings.
  expect(inkFrameId({ kind: 'meeting', id: 'm-1' })).toBe('meeting:m-1:0');
  expect(inkTargetFor({ kind: 'meeting', id: 'm-1' })).toEqual({ kind: 'meeting', id: 'm-1' });
  const big = (id: string) => ({ ...stroke(id), points: Array.from({ length: 50 }, (_, i) => [i, i]) });
  const parts = inkParts([big('a'), stroke('gone', true), big('b'), big('c')] as never, JSON.stringify(big('a')).length * 2 + 10);
  expect(parts.map((part) => part.map((element) => element.id))).toEqual([['a', 'b'], ['c']]);
  expect(inkParts([])).toEqual([[]]);
  // An editor this page has not seen needs the ink whole (its first start, a reload, Try again); the same one again keeps it.
  expect(wholeInkOnReady(new Set(), 'e1')).toBe(true);
  expect(wholeInkOnReady(new Set(['e1']), 'e1')).toBe(false);
  expect(wholeInkOnReady(new Set(['e1']), 'e2')).toBe(true);
});

test('with drawings off, or no editor on the screen, there is no sync and no ink at all', async () => {
  mockDrawings = false;
  const editor = handle();
  const { result, rerender } = await renderHook((next: ReturnType<typeof props>) => usePageInk(next), { initialProps: props(editor) });
  expect(mockFake.target).toBeNull();
  expect(result.current.ink).toBeNull();
  mockDrawings = true;
  await rerender(props(editor, { hasEditor: false }));
  expect(mockFake.target).toBeNull();
});

test('ready before the web view registered its handle: the ink is sent again until the editor says it landed', async () => {
  const editor = handle();
  setLoaded([stroke('a'), stroke('gone', true)]);
  const { result } = await renderHook(() => usePageInk(props(editor)));
  expect(result.current.ink).toEqual({ frameId: 'page:p-1:0', mode: 'pen', pencilTypes: false, pencilOnly: true, penSeen: false, eraseMode: 'stroke', eraserSize: 'medium', writes: true, paper: 'none' });
  // onReady arrives first: the send goes nowhere (no handle yet).
  await act(async () => result.current.onEditorReady('e1'));
  expect(editor.loads()).toEqual([]);
  editor.register();
  await act(async () => jest.advanceTimersByTime(INK_RESEND_MS[0]!));
  const [load] = editor.loads();
  expect(load).toMatchObject({ part: 0, parts: 1, elements: [stroke('a')] });
  // The editor says it landed: nothing more is sent.
  await act(async () => result.current.onInkLoaded(load!.generation));
  await act(async () => jest.advanceTimersByTime(10_000));
  expect(editor.loads()).toHaveLength(1);
});

test('the same editor ready again sends nothing (a new version of the text); a new editor gets the ink once', async () => {
  const editor = handle();
  editor.register();
  setLoaded([stroke('a')]);
  const { result } = await renderHook(() => usePageInk(props(editor)));
  await act(async () => result.current.onEditorReady('e1'));
  await act(async () => result.current.onInkLoaded(editor.loads().at(-1)!.generation));
  // The editor made again in the same web view (another device saved the page): it keeps its
  // ink, its undo and a stroke in progress.
  await act(async () => result.current.onInkBusy(true));
  await act(async () => result.current.onEditorReady('e1'));
  await act(async () => jest.advanceTimersByTime(10_000));
  expect(editor.loads()).toHaveLength(1);
  expect(result.current.busy).toBe(true);
  // A new editor (iOS reloaded the web view, or Try again): the ink goes once, and no stroke is in progress.
  await act(async () => result.current.onEditorReady('e2'));
  expect(result.current.busy).toBe(false);
  await act(async () => result.current.onInkLoaded(editor.loads().at(-1)!.generation));
  await act(async () => result.current.onEditorReady('e2'));
  await act(async () => jest.advanceTimersByTime(10_000));
  expect(editor.loads()).toHaveLength(2);
});

test('two sends of one ask out, answered in order: nothing more is sent (an ack never sends)', async () => {
  const editor = handle();
  editor.register();
  setLoaded([stroke('a')]);
  const { result } = await renderHook(() => usePageInk(props(editor)));
  await act(async () => result.current.onEditorReady('e1'));
  // A slow first answer: the resend goes after 1 s, so two generations of the ask are out.
  await elapse(INK_RESEND_MS[0]!);
  const [first, second] = editor.loads();
  expect([first?.ask, second?.ask, first?.generation, second?.generation]).toEqual([first?.ask, first?.ask, 1, 2]);
  await act(async () => result.current.onInkLoaded(first!.generation));
  await act(async () => result.current.onInkLoaded(second!.generation));
  await elapse(60_000);
  expect(editor.loads()).toHaveLength(2);
});

test('an earlier ask answered late sends nothing, and the new ask is sent again until it is answered', async () => {
  const editor = handle();
  editor.register();
  setLoaded([stroke('a')]);
  const { result } = await renderHook(() => usePageInk(props(editor)));
  await act(async () => result.current.onEditorReady('e1'));
  // The page read whole again while the first send is out: a new ask.
  await act(async () => mockFake.handlers?.onReset?.([]));
  const [old, current] = editor.loads();
  expect(current!.ask).not.toBe(old!.ask);
  await act(async () => result.current.onInkLoaded(old!.generation));
  expect(editor.loads()).toHaveLength(2);
  await elapse(INK_RESEND_MS[0]!);
  const resent = editor.loads().at(-1)!;
  expect([editor.loads().length, resent.ask]).toEqual([3, current!.ask]);
  await act(async () => result.current.onInkLoaded(resent.generation));
  await elapse(60_000);
  expect(editor.loads()).toHaveLength(3);
});

test('sends never answered stop after a few tries and say so; Try again and a new editor ask again', async () => {
  const editor = handle();
  editor.register();
  setLoaded([stroke('a')]);
  const { result } = await renderHook(() => usePageInk(props(editor)));
  await act(async () => result.current.onEditorReady('e1'));
  expect(result.current.loadFailed).toBe(false);
  await elapse(120_000);
  expect(editor.loads()).toHaveLength(INK_SEND_TRIES);
  expect(result.current.loadFailed).toBe(true);
  // Try again: a new ask, sent at once; its answer clears the message.
  await act(async () => result.current.retryLoad());
  expect(result.current.loadFailed).toBe(false);
  expect(editor.loads()).toHaveLength(INK_SEND_TRIES + 1);
  await act(async () => result.current.onInkLoaded(editor.loads().at(-1)!.generation));
  await elapse(60_000);
  expect(editor.loads()).toHaveLength(INK_SEND_TRIES + 1);
  // Failing again, then a new editor (a reloaded web view): it asks afresh.
  await act(async () => mockFake.handlers?.onReset?.([]));
  await elapse(120_000);
  expect(result.current.loadFailed).toBe(true);
  await act(async () => result.current.onEditorReady('e2'));
  expect(result.current.loadFailed).toBe(false);
});

test('ink goes both ways; the page read whole again (a 410) sends it whole; refusals leave the page', async () => {
  const editor = handle();
  editor.register();
  setLoaded([stroke('a')]);
  const { result } = await renderHook(() => usePageInk(props(editor, { target: { kind: 'task', id: 't-1' } })));
  await act(async () => result.current.onEditorReady('e1'));
  await act(async () => result.current.onInkLoaded(editor.loads().at(-1)!.generation));
  await act(async () => result.current.onInk([stroke('mine')], 'pen'));
  expect(mockFake.updates).toEqual([[stroke('mine')]]);
  expect(mockFake.handlers?.lastInput?.()).toBe('pen');
  mockFake.handlers?.onRemote?.([stroke('theirs')]);
  mockFake.handlers?.onRefused?.([{ id: 'mine', reason: 'This page holds as much ink as it can.' }]);
  expect(editor.calls.filter(([name]) => name !== 'inkLoad')).toEqual([
    ['inkApply', [stroke('theirs')]],
    ['inkDrop', ['mine']],
  ]);
  expect(mockSnackbar).toEqual(["Couldn't keep that ink. This page holds as much ink as it can."]);
  await act(async () => mockFake.handlers?.onReset?.([]));
  expect(editor.loads()).toHaveLength(2);
});

test('a stroke in progress is let go when the editor starts again or the app leaves the front', async () => {
  // jest-expo's AppState is a mock: the hook's listener is its last call.
  const listen = AppState.addEventListener as unknown as jest.Mock;
  const editor = handle();
  const { result } = await renderHook(() => usePageInk(props(editor)));
  await act(async () => result.current.onInkBusy(true));
  expect(result.current.busy).toBe(true);
  await act(async () => result.current.onEditorReady('e1'));
  expect(result.current.busy).toBe(false);
  await act(async () => result.current.onInkBusy(true));
  const onChange = listen.mock.calls.at(-1)?.[1] as ((state: string) => void) | undefined;
  expect(onChange).toBeDefined();
  await act(async () => onChange?.('background'));
  expect(result.current.busy).toBe(false);
});

test('Draw lets a finger draw, a read-only page draws nothing, and the tool row shows once a pen touches this page', async () => {
  const editor = handle();
  const { result, rerender } = await renderHook((next: ReturnType<typeof props>) => usePageInk(next), { initialProps: props(editor) });
  const state: PageInkState = { mode: 'pen', tool: 'pen', drawingTool: 'pen', styles: { pen: { color: '#1e1e1e', width: 0.5 }, highlighter: { color: '#ffd43b', width: 2.5 } }, penSeen: false, canUndo: false, canRedo: false, selection: 0, lost: 0 };
  await act(async () => result.current.onInkState(state));
  expect(result.current.toolsShown).toBe(false);
  await act(async () => result.current.setDraw(true));
  expect([result.current.mode, result.current.ink?.mode, result.current.toolsShown]).toEqual(['draw', 'draw', true]);
  await act(async () => result.current.onInkMode('pen'));
  expect(result.current.mode).toBe('pen');
  await act(async () => result.current.onInkState({ ...state, penSeen: true }));
  expect(result.current.toolsShown).toBe(true);
  await rerender(props(editor, { editable: false }));
  expect([result.current.mode, result.current.toolsShown]).toEqual(['off', false]);
});

test('Draw ends with the ink: drawings turned off while Draw is on gives the page its scrolling back', async () => {
  const editor = handle();
  const { result, rerender } = await renderHook((next: ReturnType<typeof props>) => usePageInk(next), { initialProps: props(editor) });
  await act(async () => result.current.setDraw(true));
  expect([result.current.draw, result.current.mode]).toEqual([true, 'draw']);
  mockDrawings = false;
  await rerender(props(editor));
  expect([result.current.active, result.current.draw, result.current.ink]).toEqual([false, false, null]);
  // Turned on again: a new sync, with Draw off (it never comes back by itself and holds the page still).
  mockDrawings = true;
  await rerender(props(editor));
  expect([result.current.active, result.current.draw, result.current.mode]).toEqual([true, false, 'pen']);
  // The same while the editor goes and comes back (no editor, no ink).
  await act(async () => result.current.setDraw(true));
  await rerender(props(editor, { hasEditor: false }));
  await rerender(props(editor));
  expect([result.current.active, result.current.draw]).toEqual([true, false]);
});

test('drawing tools hidden on this device: the ink still shows, read only, and nothing starts it here', async () => {
  const editor = handle();
  const { result } = await renderHook((next: ReturnType<typeof props>) => usePageInk(next), { initialProps: props(editor) });
  const state: PageInkState = { mode: 'pen', tool: 'pen', drawingTool: 'pen', styles: { pen: { color: '#1e1e1e', width: 0.5 }, highlighter: { color: '#ffd43b', width: 2.5 } }, penSeen: true, canUndo: false, canRedo: false, selection: 0, lost: 0 };
  await act(async () => result.current.onInkState(state));
  await act(async () => result.current.setDraw(true));
  expect([result.current.tools, result.current.mode, result.current.toolsShown]).toEqual([true, 'draw', true]);
  // Hidden (Settings, or the bar's menu): Draw ends, a pen is a finger ('off'), and the bar goes; the ink stays.
  await act(async () => setDeviceDrawingTools(false));
  expect([result.current.tools, result.current.draw, result.current.mode, result.current.toolsShown]).toEqual([false, false, 'off', false]);
  // The page still keeps others' marks on its words as its text changes (`writes`), with nothing drawn here.
  expect([result.current.active, result.current.ink?.mode, result.current.ink?.writes]).toEqual([true, 'off', true]);
  // Draw can't come back while hidden; Undo in the toast shows them again, with Draw off.
  await act(async () => result.current.setDraw(true));
  expect(result.current.mode).toBe('off');
  await act(async () => setDeviceDrawingTools(true));
  expect([result.current.tools, result.current.toolsShown]).toEqual([true, true]);
  expect(inkModeFor(true, false, false)).toBe('off');
});

test("the page's background: read from its sync, given to the editor, and chosen through the sync", async () => {
  const editor = handle();
  const { result, rerender } = await renderHook((next: ReturnType<typeof props>) => usePageInk(next), { initialProps: props(editor) });
  expect([result.current.background, result.current.ink?.paper]).toEqual(['none', 'none']);
  await act(async () => result.current.setBackground?.('ruled-narrow'));
  expect(mockFake.backgrounds).toEqual(['ruled-narrow']);
  expect([result.current.background, result.current.ink?.paper]).toEqual(['ruled-narrow', 'ruled-narrow']);
  // A read-only page shows the paper and offers no choice.
  await rerender(props(editor, { editable: false }));
  expect([result.current.ink?.paper, result.current.setBackground]).toEqual(['ruled-narrow', null]);
});

test('Pencil only: once a pen was used, the page scrolls under a finger in Draw too, and holds still just after a stroke', async () => {
  const editor = handle();
  const { result } = await renderHook(() => usePageInk(props(editor)));
  const state: PageInkState = { mode: 'pen', tool: 'pen', drawingTool: 'pen', styles: { pen: { color: '#1e1e1e', width: 0.5 }, highlighter: { color: '#ffd43b', width: 2.5 } }, penSeen: false, canUndo: false, canRedo: false, selection: 0, lost: 0 };
  expect(result.current.scrollable).toBe(true);
  // No pen yet: Draw is for a finger, so the page holds still.
  await act(async () => result.current.setDraw(true));
  expect(result.current.scrollable).toBe(false);
  // A pen draws: remembered on this device, and the finger scrolls again.
  await act(async () => result.current.onInkState({ ...state, penSeen: true }));
  expect(useDeviceDrawingTools.getState().penSeen).toBe(true);
  expect(result.current.ink).toMatchObject({ pencilOnly: true, penSeen: true });
  expect(result.current.scrollable).toBe(true);
  // A stroke in progress, and the moment after it, hold the page still against the hand that held the pen.
  await act(async () => result.current.onInkBusy(true));
  expect(result.current.scrollable).toBe(false);
  await act(async () => result.current.onInkBusy(false));
  expect(result.current.scrollable).toBe(false);
  await act(async () => jest.advanceTimersByTime(PALM_AFTER_PEN_MS));
  expect(result.current.scrollable).toBe(true);
  // Pencil only off: a finger draws in Draw again.
  await act(async () => useDeviceDrawingTools.getState().setPencilOnly(false));
  expect(result.current.scrollable).toBe(false);
});
