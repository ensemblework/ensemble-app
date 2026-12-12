import { act, renderHook } from '@testing-library/react-native';
import type { RefObject } from 'react';

import { sharedDocumentReads } from '@/api/hub/file-ink';
import type { InkElementJson } from '@/dom/page-editor/commands';
import type { FileAnnotateHandle } from '@/dom/file-annotate/file-annotate';
import { mockFileDrawApi } from '@/mocks/file-annotate';

import { darkOnGlass } from '../pages/page-ink-tools';

import { FILE_CHANGED, inkProblem } from './file-annotate-screen';
import { canAnnotateOn } from './open-file';
import { liveInk, summarise, useFileInk } from './use-file-ink';

/**
 * The annotation screen's ink (use-file-ink.ts) against mock mode's file drawing API: a page's sync starts when
 * the web view asks for its ink, the ink goes to the web view whole once per web view, the person's strokes save
 * to their page, and the screen says when ink isn't saved.
 */

// The pen bar (Reanimated and Gesture Handler) is tested on its own.
jest.mock('../pages/ink-bar', () => ({ InkBar: () => null, useInkBarPlace: () => ({ edge: 'top', along: 1 }) }));
jest.mock('@/api/config', () => ({ config: { useMocks: true, apiUrl: 'https://hub.test' } }));
jest.mock('@/api/hub/drawing-outbox-store', () => ({ deviceOutbox: null }));
jest.mock('@/screens/pages/pages-snackbar', () => ({ showPagesSnackbar: jest.fn() }));
jest.mock('@/dom/file-annotate/file-annotate', () => ({}));

type Sent = ['reset' | 'apply' | 'drop', number, unknown];

function fakeEditor() {
  const sent: Sent[] = [];
  const handle: FileAnnotateHandle = {
    filePart: () => {},
    inkReset: (page, elements) => void sent.push(['reset', page, elements.map((element) => element.id)]),
    inkApply: (page, elements) => void sent.push(['apply', page, elements.map((element) => element.id)]),
    inkDrop: (page, ids) => void sent.push(['drop', page, ids]),
    inkCommand: () => {},
  };
  return { ref: { current: handle } as RefObject<FileAnnotateHandle | null>, sent };
}

const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 20))));
const stroke = (id: string): InkElementJson => ({ id, type: 'freedraw', version: 1, versionNonce: 3, index: 'a0', isDeleted: false, x: 4, y: 4, points: [[0, 0], [5, 5]] });
const SIZES = [
  { width: 612, height: 792 },
  { width: 612, height: 792 },
];

test("a page's ink reaches the web view once it is read, strokes save to their page, and a restarted web view gets it again", async () => {
  const editor = fakeEditor();
  const api = sharedDocumentReads(mockFileDrawApi);
  const { result, unmount } = await renderHook(() => useFileInk({ fileId: 'ink-file', scope: 'mock', on: true, api, editor: editor.ref }));
  await act(async () => {
    result.current.ready('view-1');
    result.current.opened(SIZES);
    result.current.pageNear(1);
  });
  await settle();
  // Nothing drawn yet: page 2's ink is empty, and goes to the web view once.
  expect(editor.sent).toEqual([['reset', 1, []]]);
  await act(async () => result.current.pageNear(1));
  expect(editor.sent).toHaveLength(1);

  // A stroke on page 2 opens the file's drawing and saves on that page.
  await act(async () => result.current.ink(1, [stroke('mark')], 'pen'));
  // The sync sends a quarter second after the last change.
  await act(async () => void (await new Promise((done) => setTimeout(done, 600))));
  const document = (await mockFileDrawApi.document({ kind: 'file', id: 'ink-file' })).document!;
  expect(document.pages.map((page) => page.sourcePageIndex)).toEqual([0, 1]);
  const read = await mockFileDrawApi.page({ kind: 'file', id: 'ink-file' }, document.pages[1]!.id);
  expect(read.elements.map((element) => element.id)).toEqual(['mark']);
  expect(result.current.summary).toEqual({ status: 'saved', reason: null, loadFailed: false, changed: false });

  // The web view restarted: the page's ink goes to it again when it asks.
  await act(async () => {
    result.current.ready('view-2');
    result.current.pageNear(1);
  });
  expect(editor.sent.at(-1)).toEqual(['reset', 1, ['mark']]);
  await unmount();
});

test('pages asked for before the account is known start once it is', async () => {
  const editor = fakeEditor();
  const api = sharedDocumentReads(mockFileDrawApi);
  const { result, rerender, unmount } = await renderHook(({ scope }: { scope: string | null }) => useFileInk({ fileId: 'late-file', scope, on: true, api, editor: editor.ref }), { initialProps: { scope: null as string | null } });
  await act(async () => {
    result.current.ready('view-1');
    result.current.pageNear(0);
  });
  await settle();
  expect(editor.sent).toEqual([]);
  await rerender({ scope: 'mock' });
  await settle();
  expect(editor.sent).toEqual([['reset', 0, []]]);
  await unmount();
});

describe('what the screen says about the ink', () => {
  const ok = { status: 'saved' as const, reason: null, loadFailed: false, changed: false };

  it('shows the page that needs the person most, and pages whose ink could not be read', () => {
    expect(summarise([])).toEqual(ok);
    expect(summarise([{ loaded: true, status: 'saved', reason: null }, { loaded: true, status: 'device', reason: null }, { loaded: true, status: 'saving', reason: null }])).toMatchObject({ status: 'device' });
    expect(summarise([{ loaded: true, status: 'device', reason: null }, { loaded: true, status: 'failed', reason: 'Too big.' }])).toEqual({ ...ok, status: 'failed', reason: 'Too big.' });
    expect(summarise([{ loaded: false, status: 'saved', reason: 'Offline.' }])).toEqual({ ...ok, loadFailed: true });
  });

  it('says the file changed after its marks were made, only when it has marks', () => {
    const changed = { sourceChanged: true };
    expect(summarise([{ loaded: true, status: 'saved', reason: null, document: changed, elements: [] }]).changed).toBe(false);
    expect(summarise([{ loaded: true, status: 'saved', reason: null, document: changed, elements: [{ ...stroke('gone'), isDeleted: true }] as never }]).changed).toBe(false);
    expect(summarise([{ loaded: true, status: 'saved', reason: null, document: changed, elements: [] }, { loaded: true, status: 'saved', reason: null, document: changed, elements: [stroke('mark')] as never }]).changed).toBe(true);
    expect(summarise([{ loaded: true, status: 'saved', reason: null, document: { sourceChanged: false }, elements: [stroke('mark')] as never }]).changed).toBe(false);
  });

  it('says why ink is not saved, and nothing when it is', () => {
    expect(inkProblem(ok)).toBeNull();
    expect(inkProblem({ ...ok, status: 'saving' })).toBeNull();
    expect(inkProblem({ ...ok, status: 'device' })).toMatch(/on this device/);
    expect(inkProblem({ ...ok, status: 'failed', reason: 'Too big.' })).toBe("Ink couldn't be saved. Too big.");
    expect(inkProblem({ ...ok, loadFailed: true })).toBe("The file's ink couldn't be loaded.");
    expect(inkProblem({ ...ok, changed: true })).toBe(FILE_CHANGED);
    expect(inkProblem({ ...ok, status: 'device', changed: true })).toBe(`Ink saved on this device. It goes up when you are back online. ${FILE_CHANGED}`);
  });

  it('sends the web view live strokes only', () => {
    expect(liveInk([stroke('a'), { ...stroke('b'), isDeleted: true }] as never).map((element) => element.id)).toEqual(['a']);
  });
});

test('Annotate is offered on a tablet-sized window, in either orientation, and not on a phone', () => {
  expect(canAnnotateOn(1024, 768)).toBe(true);
  expect(canAnnotateOn(768, 1024)).toBe(true);
  expect(canAnnotateOn(744, 1133)).toBe(true);
  expect(canAnnotateOn(393, 852)).toBe(false);
  expect(canAnnotateOn(852, 393)).toBe(false);
});

test("on light paper, only dark ink gets a ring on the tool row's dark glass", () => {
  expect(darkOnGlass('#1e1e1e')).toBe(true);
  expect(darkOnGlass('#000000')).toBe(true);
  for (const colour of ['#1971c2', '#e03131', '#2f9e44', '#f08c00', '#ffffff']) expect(darkOnGlass(colour)).toBe(false);
  expect(darkOnGlass('black')).toBe(false);
});
