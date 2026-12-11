import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { PageDocument } from '@/dom/page-editor/page-doc';

import { ApiError } from '../client';
import type { PageVersion } from './pages';
import { usePageDraft } from './pages-draft';

/**
 * `usePageDraft` for a meeting's notes against the API (mocked): they save through the meeting's own route, made from
 * the notes they were edited from, as a project's page does. A save the same as its base is never sent, only a 409
 * with `SAVE_CONFLICT` is a conflict, and Keep mine saves over the notes the 409 brought.
 */

type MeetingSave = { revision: number; content: PageDocument; base: PageDocument | null };
const mockSaves: { id: string; body: MeetingSave }[] = [];
let mockSaveAnswer: () => Promise<unknown> = () => Promise.resolve(null);
let mockLatest: PageVersion | null = null;
jest.mock('./meetings', () => ({
  ...jest.requireActual('./meetings'),
  saveMeetingNotes: (id: string, body: MeetingSave) => {
    mockSaves.push({ id, body });
    return mockSaveAnswer();
  },
  fetchMeetingNotesVersion: () => (mockLatest ? Promise.resolve(mockLatest) : Promise.reject(new TypeError('Network request failed'))),
}));

const doc = (text: string, blockId?: string): PageDocument => ({ type: 'doc', content: [{ type: 'paragraph', ...(blockId ? { attrs: { blockId } } : {}), content: [{ type: 'text', text }] }] });
/** `doc(text, blockId)` with its keys in another order: the same value, though not the same JSON. */
const reordered = (text: string, blockId: string) => ({ content: [{ content: [{ text, type: 'text' }], attrs: { blockId }, type: 'paragraph' }], type: 'doc' }) as unknown as PageDocument;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const meeting = { kind: 'meeting' as const, id: 'm-1' };
const version = (revision: number, content: PageDocument | null): PageVersion => ({ revision, content, fromNotes: false });
const conflictWith = (current: { content: PageDocument; updatedAt: string }) =>
  new ApiError(409, 'This changed in another place. Choose which version to save.', 'SAVE_CONFLICT', { code: 'SAVE_CONFLICT', current: { id: 'm-1', title: 'Weekly', notes: '', ...current } });

function draftFor(page: PageVersion) {
  return renderHook(({ page, hold }: { page: PageVersion; hold: boolean }) => usePageDraft(meeting, page, { hold }), { wrapper, initialProps: { page, hold: false } });
}

beforeEach(() => {
  mockSaves.length = 0;
  mockLatest = null;
  mockSaveAnswer = () => Promise.resolve(null);
});

test("a meeting's notes save through the meeting, from the notes the hub has; Keep mine saves over the notes the 409 brought", async () => {
  // Notes never written: the hub has none, and the first save says so.
  mockSaveAnswer = () => Promise.resolve({ revision: 200, content: doc('Decisions', 'b0'), updatedAt: null });
  const { result } = await draftFor(version(100, null));
  await act(async () => result.current.edit(doc('Decisions')));
  await settle();
  expect(mockSaves).toEqual([{ id: 'm-1', body: { revision: 100, content: doc('Decisions'), base: null } }]);
  expect(result.current.state).toMatchObject({ status: 'saved', base: { revision: 200, content: doc('Decisions', 'b0') } });

  // Someone wrote in the meeting on the web: the hub refuses with the notes as it found them, and the draft waits.
  const theirs = { content: doc('theirs', 'b0'), updatedAt: '2026-12-11T12:00:00.000Z' };
  mockSaveAnswer = () => Promise.reject(conflictWith(theirs));
  await act(async () => result.current.edit(doc('mine')));
  await settle();
  expect(result.current.state).toMatchObject({ status: 'conflict', draft: doc('mine') });
  // Keep mine: those notes are the base (nothing fetched: a fetch would fail here), and the draft saves over them.
  mockSaveAnswer = () => Promise.resolve({ revision: 400, content: doc('mine', 'b0'), updatedAt: null });
  await act(async () => result.current.overwrite());
  await settle();
  expect(mockSaves.at(-1)).toEqual({ id: 'm-1', body: { revision: Date.parse(theirs.updatedAt), content: doc('mine'), base: doc('theirs', 'b0') } });
  expect(result.current.state.status).toBe('saved');
});

test('a typo typed and taken back while someone else saved: nothing is sent, and their notes reach the editor before the next edit', async () => {
  const mine = version(100, doc('plan', 'b0'));
  const { result, rerender } = await draftFor(mine);
  const theirs = version(200, doc('plan, theirs', 'b0'));
  await rerender({ page: mine, hold: true });
  await rerender({ page: theirs, hold: true });
  expect(result.current.state.loaded).toEqual(doc('plan', 'b0'));
  // A letter typed and deleted inside the pause: the editor's change is the notes it started from (keys in another order).
  await act(async () => result.current.edit(reordered('plan', 'b0')));
  await settle();
  expect(mockSaves).toEqual([]);
  expect(result.current.state).toMatchObject({ status: 'saved', draft: null, base: { revision: 100 } });
  // The person stops typing: their notes are what the editor shows, and the next edit is made from them.
  await rerender({ page: theirs, hold: false });
  expect(result.current.state).toMatchObject({ loaded: doc('plan, theirs', 'b0'), base: { revision: 200 } });
  mockSaveAnswer = () => Promise.resolve({ revision: 300, content: doc('plan, theirs!', 'b0'), updatedAt: null });
  await act(async () => result.current.edit(doc('plan, theirs!', 'b0')));
  await settle();
  expect(mockSaves).toEqual([{ id: 'm-1', body: { revision: 200, content: doc('plan, theirs!', 'b0'), base: doc('plan, theirs', 'b0') } }]);
});

test('an offline edit undone while someone else saved: nothing is sent back online, and their notes load', async () => {
  const { result, rerender } = await draftFor(version(100, doc('plan', 'b0')));
  mockSaveAnswer = () => Promise.reject(new TypeError('Network request failed'));
  await act(async () => result.current.edit(doc('plan, offline', 'b0')));
  await settle();
  expect(result.current.state).toMatchObject({ status: 'failed', draft: doc('plan, offline', 'b0') });
  await rerender({ page: version(200, doc('plan, theirs', 'b0')), hold: false });
  expect(result.current.state.loaded).toEqual(doc('plan', 'b0'));
  // The person undoes the edit: the draft is the base again, so there is nothing to save, and their notes load.
  mockSaveAnswer = () => Promise.resolve(null);
  await act(async () => result.current.edit(doc('plan', 'b0')));
  await settle();
  expect(mockSaves).toHaveLength(1);
  expect(result.current.state).toMatchObject({ status: 'saved', draft: null, loaded: doc('plan, theirs', 'b0'), base: { revision: 200 } });
});

test('a 409 without the conflict code is a failed save for a meeting', async () => {
  for (const error of [new ApiError(409, 'Busy, try again.'), new ApiError(409, 'Name taken.', 'NAME_TAKEN')]) {
    mockSaveAnswer = () => Promise.reject(error);
    const { result } = await draftFor(version(1, doc('plan')));
    await act(async () => result.current.edit(doc('mine')));
    await settle();
    expect(result.current.state).toMatchObject({ status: 'failed', draft: doc('mine'), error: error.message });
  }
});
