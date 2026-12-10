import { act, renderHook } from '@testing-library/react-native';
import type { RefObject } from 'react';

import type { PageEditorHandle, PageInkState } from '@/dom/page-editor/commands';

import { inkFrameId, inkModeFor, inkTargetFor, usePageInk, wholeInkDue } from './use-page-ink';

let mockDrawings = true;
jest.mock('@/api/hub/shell', () => ({ useModuleOn: () => mockDrawings }));

type Handlers = { onRemote?: (elements: unknown[]) => void; onRefused?: (refusals: { id: string; reason: string }[]) => void; lastInput?: () => string | undefined };
const mockFake = {
  target: null as unknown,
  handlers: null as Handlers | null,
  updates: [] as unknown[][],
  snapshot: { loaded: false, status: 'saved', reason: null, elements: [] as unknown[] },
};
const mockSync = { update: (elements: unknown[]) => mockFake.updates.push(elements) };
jest.mock('./use-whiteboard-sync', () => ({
  useDrawingSync: (target: unknown, _scope: unknown, handlers: Handlers) => {
    mockFake.target = target;
    mockFake.handlers = handlers;
    return { sync: target ? mockSync : null, snapshot: mockFake.snapshot };
  },
}));
const mockSnackbar: string[] = [];
jest.mock('./pages-snackbar', () => ({ showPagesSnackbar: (text: string) => mockSnackbar.push(text) }));
jest.mock('@/utils/haptics', () => ({ haptics: { error: () => undefined } }));
jest.mock('./whiteboard-pen', () => {
  const state = { used: false, setUsed: () => (state.used = true) };
  return { useWhiteboardPen: (pick: (value: typeof state) => unknown) => pick(state) };
});

const stroke = (id: string) => ({ id, type: 'freedraw', version: 1, versionNonce: 1 });

/** The editor's handle: before its web view registers it, it has no ink methods (as Expo's ref Proxy). */
function handle() {
  const calls: [string, unknown][] = [];
  const ready: PageEditorHandle = {
    inkReset: (elements) => void calls.push(['reset', elements]),
    inkApply: (elements) => void calls.push(['apply', elements]),
    inkDrop: (ids) => void calls.push(['drop', ids]),
    inkCommand: (command) => void calls.push(['command', command]),
  } as PageEditorHandle;
  const ref: RefObject<PageEditorHandle | null> = { current: {} as PageEditorHandle };
  return { ref, calls, register: () => (ref.current = ready) };
}

beforeEach(() => {
  mockDrawings = true;
  mockFake.updates = [];
  mockFake.snapshot = { loaded: false, status: 'saved', reason: null, elements: [] };
  mockSnackbar.length = 0;
});

test('the mode, target and canvas key, as the web has them', () => {
  expect(inkModeFor(true, false)).toBe('pen');
  expect(inkModeFor(true, true)).toBe('draw');
  expect(inkModeFor(false, true)).toBe('off');
  expect(inkTargetFor({ kind: 'task', id: 't-1' })).toEqual({ kind: 'task', id: 't-1' });
  expect(inkFrameId({ kind: 'page', id: 'p-1' })).toBe('page:p-1:0');
  expect(wholeInkDue({ loaded: true, readyCount: 0, sentFor: 0 })).toBe(false);
  expect(wholeInkDue({ loaded: true, readyCount: 1, sentFor: 0 })).toBe(true);
  expect(wholeInkDue({ loaded: true, readyCount: 1, sentFor: 1 })).toBe(false);
  expect(wholeInkDue({ loaded: false, readyCount: 2, sentFor: 1 })).toBe(false);
});

test('with mockDrawings off there is no sync and no ink in the editor at all', async () => {
  mockDrawings = false;
  const editor = handle();
  const { result } = await renderHook(() => usePageInk({ target: { kind: 'page', id: 'p-1' }, editable: true, scope: 'acct', editor: editor.ref }));
  expect(mockFake.target).toBeNull();
  expect(result.current.ink).toBeNull();
  expect(result.current.active).toBe(false);
});

test('the page’s ink goes in whole once the editor says it is ready, and again after a reload, never before', async () => {
  const editor = handle();
  mockFake.snapshot = { ...mockFake.snapshot, loaded: true, elements: [stroke('a')] };
  const { result, rerender } = await renderHook(() => usePageInk({ target: { kind: 'page', id: 'p-1' }, editable: true, scope: 'acct', editor: editor.ref }));
  expect(mockFake.target).toEqual({ kind: 'page', id: 'p-1' });
  expect(result.current.ink).toEqual({ frameId: 'page:p-1:0', mode: 'pen', penFirst: false });
  // Loaded, but the editor's web view has not said it is ready: its handle has no ink methods yet.
  expect(editor.calls).toEqual([]);
  editor.register();
  await act(async () => result.current.onEditorReady());
  expect(editor.calls).toEqual([['reset', [stroke('a')]]]);
  // This person's own strokes change the snapshot: nothing is sent whole again.
  mockFake.snapshot = { ...mockFake.snapshot, elements: [stroke('a'), stroke('b')] };
  await rerender({});
  expect(editor.calls).toHaveLength(1);
  // The web view was reloaded (iOS ended it): it says it is ready again and gets the whole page.
  await act(async () => result.current.onEditorReady());
  expect(editor.calls.at(-1)).toEqual(['reset', [stroke('a'), stroke('b')]]);
});

test('ink goes both ways: strokes to the sync, copies from elsewhere and refusals to the editor', async () => {
  const editor = handle();
  editor.register();
  const { result } = await renderHook(() => usePageInk({ target: { kind: 'task', id: 't-1' }, editable: true, scope: 'acct', editor: editor.ref }));
  await act(async () => result.current.onInk([stroke('mine')], 'pen'));
  expect(mockFake.updates).toEqual([[stroke('mine')]]);
  expect(mockFake.handlers?.lastInput?.()).toBe('pen');
  mockFake.handlers?.onRemote?.([stroke('theirs')]);
  mockFake.handlers?.onRefused?.([{ id: 'mine', reason: 'This page holds as much ink as it can.' }]);
  expect(editor.calls).toEqual([
    ['apply', [stroke('theirs')]],
    ['drop', ['mine']],
  ]);
  expect(mockSnackbar).toEqual(["Couldn't keep that ink. This page holds as much ink as it can."]);
});

test('Draw lets a finger draw, a read-only page draws nothing, and the tool row shows once a pen is seen', async () => {
  const editor = handle();
  const props = { target: { kind: 'page' as const, id: 'p-1' }, editable: true, scope: 'acct', editor: editor.ref };
  const { result, rerender } = await renderHook((next: typeof props) => usePageInk(next), { initialProps: props });
  const state: PageInkState = { mode: 'pen', tool: 'pen', drawingTool: 'pen', styles: { pen: { color: '#1e1e1e', width: 0.5 }, highlighter: { color: '#ffd43b', width: 2.5 } }, penSeen: false, canUndo: false, canRedo: false, selection: 0, lost: 0 };
  await act(async () => result.current.onInkState(state));
  expect(result.current.toolsShown).toBe(false);
  await act(async () => result.current.setDraw(true));
  expect([result.current.mode, result.current.ink?.mode, result.current.toolsShown]).toEqual(['draw', 'draw', true]);
  // Escape in the ink ends Draw.
  await act(async () => result.current.onInkMode('pen'));
  expect(result.current.mode).toBe('pen');
  await act(async () => result.current.onInkState({ ...state, penSeen: true }));
  expect(result.current.toolsShown).toBe(true);
  await rerender({ ...props, editable: false });
  expect([result.current.mode, result.current.toolsShown]).toEqual(['off', false]);
});
