import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { PageDocument } from '@/dom/page-editor/page-doc';

import { ApiError } from '../client';
import type { PageTarget, PageVersion } from './pages';
import { usePageDraft } from './pages-draft';

/**
 * `usePageDraft` against the API (mocked): a project's page saves through the project's own route, made from the
 * content it was edited from; a page's through the pages routes. What counts as a conflict, what the newer version is,
 * and what happens when it cannot be fetched.
 */

type ProjectSave = { revision: number; content: PageDocument; base: PageDocument | null };
const mockSaves: { id: string; body: ProjectSave }[] = [];
let mockSaveAnswer: () => Promise<unknown> = () => Promise.resolve(null);
let mockLatest: PageVersion | null = null;
const mockFetchFails = () => Promise.reject(new TypeError('Network request failed'));
jest.mock('./project-notes', () => ({
  ...jest.requireActual('./project-notes'),
  saveProjectNotes: (id: string, body: ProjectSave) => {
    mockSaves.push({ id, body });
    return mockSaveAnswer();
  },
  fetchProjectNotesVersion: () => (mockLatest ? Promise.resolve(mockLatest) : mockFetchFails()),
}));
const mockPageSaves: { revision: number; content: PageDocument }[] = [];
jest.mock('./pages', () => ({
  ...jest.requireActual('./pages'),
  savePage: (_target: unknown, body: { revision: number; content: PageDocument }) => {
    mockPageSaves.push(body);
    return mockSaveAnswer();
  },
  fetchPageVersion: () => (mockLatest ? Promise.resolve(mockLatest) : mockFetchFails()),
}));

const doc = (text: string, blockId?: string): PageDocument => ({ type: 'doc', content: [{ type: 'paragraph', ...(blockId ? { attrs: { blockId } } : {}), content: [{ type: 'text', text }] }] });
/** `doc(text, blockId)` with its keys in another order: the same value, though not the same JSON. */
const reordered = (text: string, blockId: string) => ({ content: [{ content: [{ text, type: 'text' }], attrs: { blockId }, type: 'paragraph' }], type: 'doc' }) as unknown as PageDocument;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const project = { kind: 'project' as const, id: 'pr-1' };
const version = (revision: number, content: PageDocument): PageVersion => ({ revision, content, fromNotes: false });
const conflictWith = (current: { content: PageDocument; updatedAt: string }) =>
  new ApiError(409, 'This project changed in another place.', 'SAVE_CONFLICT', { error: 'This project changed in another place.', code: 'SAVE_CONFLICT', current: { id: 'pr-1', notes: '', ...current } });

function draftFor(target: PageTarget, page: PageVersion) {
  return renderHook(({ page, hold }: { page: PageVersion; hold: boolean }) => usePageDraft(target, page, { hold }), { wrapper, initialProps: { page, hold: false } });
}

beforeEach(() => {
  mockSaves.length = 0;
  mockPageSaves.length = 0;
  mockLatest = null;
  mockSaveAnswer = () => Promise.resolve(null);
});

test("a project's page saves through the project, from its base; Keep mine saves over the version the 409 brought", async () => {
  mockSaveAnswer = () => Promise.resolve({ revision: 200, content: doc('plan, more', 'b0'), updatedAt: null });
  const { result } = await draftFor(project, version(100, doc('plan', 'b0')));
  await act(async () => result.current.edit(doc('plan, more')));
  await settle();
  expect(mockSaves).toEqual([{ id: 'pr-1', body: { revision: 100, content: doc('plan, more'), base: doc('plan', 'b0') } }]);
  // The next save is made from the page as stored (the server named its block).
  expect(result.current.state).toMatchObject({ status: 'saved', base: { revision: 200, content: doc('plan, more', 'b0') } });

  // Someone else changed it: the server refuses with the page as it found it, and the draft waits.
  const theirs = { content: doc('theirs', 'b0'), updatedAt: '2026-12-11T12:00:00.000Z' };
  mockSaveAnswer = () => Promise.reject(conflictWith(theirs));
  await act(async () => result.current.edit(doc('mine')));
  await settle();
  expect(result.current.state).toMatchObject({ status: 'conflict', draft: doc('mine') });
  // Keep mine: that version becomes the base (nothing fetched: a fetch would fail here), and the draft saves over it.
  mockSaveAnswer = () => Promise.resolve({ revision: 400, content: doc('mine', 'b0'), updatedAt: null });
  await act(async () => result.current.overwrite());
  await settle();
  expect(mockSaves.at(-1)).toEqual({ id: 'pr-1', body: { revision: Date.parse(theirs.updatedAt), content: doc('mine'), base: doc('theirs', 'b0') } });
  expect(result.current.state.status).toBe('saved');
});

test("Reload shows the version a project's 409 brought, without fetching", async () => {
  const { result } = await draftFor(project, version(100, doc('plan', 'b0')));
  const theirs = { content: doc('theirs', 'b0'), updatedAt: '2026-12-11T12:00:00.000Z' };
  mockSaveAnswer = () => Promise.reject(conflictWith(theirs));
  await act(async () => result.current.edit(doc('mine')));
  await settle();
  await act(async () => result.current.reload());
  expect(result.current.state).toMatchObject({ status: 'saved', draft: null, loaded: doc('theirs', 'b0'), base: { content: doc('theirs', 'b0') } });
});

test('a typo typed and taken back while someone else saved: nothing is sent, and their version reaches the editor before the next edit', async () => {
  const mine = version(100, doc('plan', 'b0'));
  const { result, rerender } = await draftFor(project, mine);
  // The person is typing; another device's version comes in and waits.
  const theirs = version(200, doc('plan, theirs', 'b0'));
  await rerender({ page: mine, hold: true });
  await rerender({ page: theirs, hold: true });
  expect(result.current.state.loaded).toEqual(doc('plan', 'b0'));
  // A letter typed and deleted inside the pause: the editor's change is the page it started from (keys in another order).
  await act(async () => result.current.edit(reordered('plan', 'b0')));
  await settle();
  expect(mockSaves).toEqual([]);
  expect(result.current.state).toMatchObject({ status: 'saved', draft: null, base: { revision: 100 } });
  // The person stops typing: their version is what the editor shows, and the next edit is made from it.
  const loads = result.current.state.loads;
  await rerender({ page: theirs, hold: false });
  expect(result.current.state).toMatchObject({ loaded: doc('plan, theirs', 'b0'), base: { revision: 200 }, loads: loads + 1 });
  mockSaveAnswer = () => Promise.resolve({ revision: 300, content: doc('plan, theirs!', 'b0'), updatedAt: null });
  await act(async () => result.current.edit(doc('plan, theirs!', 'b0')));
  await settle();
  expect(mockSaves).toEqual([{ id: 'pr-1', body: { revision: 200, content: doc('plan, theirs!', 'b0'), base: doc('plan, theirs', 'b0') } }]);
});

test('an offline edit undone while someone else saved: nothing is sent back online, and their version loads', async () => {
  const mine = version(100, doc('plan', 'b0'));
  const { result, rerender } = await draftFor(project, mine);
  mockSaveAnswer = () => Promise.reject(new TypeError('Network request failed'));
  await act(async () => result.current.edit(doc('plan, offline', 'b0')));
  await settle();
  expect(result.current.state).toMatchObject({ status: 'failed', draft: doc('plan, offline', 'b0') });
  // Another device saves; it waits behind the draft.
  const theirs = version(200, doc('plan, theirs', 'b0'));
  await rerender({ page: theirs, hold: false });
  expect(result.current.state.loaded).toEqual(doc('plan', 'b0'));
  // The person undoes the edit: the draft is the base again, so there is nothing to save, and their version loads.
  mockSaveAnswer = () => Promise.resolve(null);
  await act(async () => result.current.edit(doc('plan', 'b0')));
  await settle();
  expect(mockSaves).toHaveLength(1);
  expect(result.current.state).toMatchObject({ status: 'saved', draft: null, loaded: doc('plan, theirs', 'b0'), base: { revision: 200 } });
});

test("an edit during a running project save is saved next, from what the first save stored (no 409)", async () => {
  let answerFirst: (value: unknown) => void = () => {};
  mockSaveAnswer = () => new Promise((done) => (answerFirst = done));
  const { result } = await draftFor(project, version(100, doc('plan', 'b0')));
  await act(async () => result.current.edit(doc('plan, one')));
  await settle();
  expect(result.current.state.status).toBe('saving');
  await act(async () => result.current.edit(doc('plan, one, two')));
  mockSaveAnswer = () => Promise.resolve({ revision: 300, content: doc('plan, one, two', 'b0'), updatedAt: null });
  await act(async () => answerFirst({ revision: 200, content: doc('plan, one', 'b0'), updatedAt: null }));
  await settle();
  expect(mockSaves.map((save) => save.body)).toEqual([
    { revision: 100, content: doc('plan, one'), base: doc('plan', 'b0') },
    { revision: 200, content: doc('plan, one, two'), base: doc('plan, one', 'b0') },
  ]);
  expect(result.current.state).toMatchObject({ status: 'saved', base: { revision: 300 } });
});

test('a 409 without the conflict code is a failed save: projects need SAVE_CONFLICT, pages none or REVISION_CONFLICT', async () => {
  const cases: [PageTarget, ApiError, string][] = [
    [project, new ApiError(409, 'Busy, try again.'), 'failed'],
    [project, new ApiError(409, 'Name taken.', 'NAME_TAKEN'), 'failed'],
    [{ kind: 'page', id: 'p-1' }, new ApiError(409, 'Page changed.'), 'conflict'],
    [{ kind: 'page', id: 'p-1' }, new ApiError(409, 'Page changed.', 'REVISION_CONFLICT'), 'conflict'],
    [{ kind: 'task', id: 't-1' }, new ApiError(409, 'Too deep.', 'PAGE_TOO_DEEP'), 'failed'],
  ];
  for (const [target, error, status] of cases) {
    mockSaveAnswer = () => Promise.reject(error);
    const { result } = await draftFor(target, version(1, doc('plan')));
    await act(async () => result.current.edit(doc('mine')));
    await settle();
    expect([target.kind, error.code, result.current.state.status]).toEqual([target.kind, error.code, status]);
    if (status === 'failed') expect(result.current.state).toMatchObject({ draft: doc('mine'), error: error.message });
  }
});

test("Keep mine and Reload when the newer version can't be fetched: the draft stays, as a failed save to try again", async () => {
  const page = { kind: 'page' as const, id: 'p-1' };
  mockSaveAnswer = () => Promise.reject(new ApiError(409, 'This page changed in another place.'));
  const { result } = await draftFor(page, version(1, doc('plan')));
  await act(async () => result.current.edit(doc('mine')));
  await settle();
  expect(result.current.state.status).toBe('conflict');
  await act(async () => result.current.overwrite());
  expect(result.current.state).toMatchObject({ status: 'failed', draft: doc('mine'), error: "Couldn't get the newer version. Network request failed" });
  // Try again meets the conflict again; Reload can't fetch either, and keeps the draft.
  await act(async () => result.current.retry());
  await settle();
  expect(result.current.state.status).toBe('conflict');
  await act(async () => result.current.reload());
  expect(result.current.state).toMatchObject({ status: 'failed', draft: doc('mine') });
  // Once it can: Reload shows the newer version.
  mockLatest = version(5, doc('theirs'));
  await act(async () => result.current.retry());
  await settle();
  await act(async () => result.current.reload());
  expect(result.current.state).toMatchObject({ status: 'saved', draft: null, loaded: doc('theirs'), base: { revision: 5 } });
  expect(mockPageSaves).toHaveLength(3);
});
