import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { PageDocument } from '@/dom/page-editor/page-doc';

import { ApiError } from '../client';
import type { PageVersion } from './pages';
import { usePageDraft } from './pages-draft';

/** A meeting's notes save through the meeting's own route, made from the notes they were edited from. */

const mockSaves: { id: string; body: { revision: number; content: PageDocument; base: PageDocument | null } }[] = [];
let mockSaveAnswer: () => Promise<unknown> = () => Promise.resolve(null);
let mockLatest: PageVersion | null = null;
jest.mock('./meetings', () => ({
  ...jest.requireActual('./meetings'),
  saveMeetingNotes: (id: string, body: { revision: number; content: PageDocument; base: PageDocument | null }) => {
    mockSaves.push({ id, body });
    return mockSaveAnswer();
  },
  fetchMeetingNotesVersion: () => Promise.resolve(mockLatest),
}));

const doc = (text: string, blockId?: string): PageDocument => ({ type: 'doc', content: [{ type: 'paragraph', ...(blockId ? { attrs: { blockId } } : {}), content: [{ type: 'text', text }] }] });
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));

test("a meeting's notes save through the meeting, from the notes the hub has; a conflict waits for Keep mine", async () => {
  const target = { kind: 'meeting' as const, id: 'm-1' };
  // Notes never written: the hub has none, and the first save says so.
  const first: PageVersion = { revision: 100, content: null, fromNotes: false };
  mockSaveAnswer = () => Promise.resolve({ revision: 200, content: doc('Decisions', 'b0'), updatedAt: null });
  const { result } = await renderHook(() => usePageDraft(target, first), { wrapper });
  await act(async () => result.current.edit(doc('Decisions')));
  await settle();
  expect(mockSaves).toEqual([{ id: 'm-1', body: { revision: 100, content: doc('Decisions'), base: null } }]);
  expect(result.current.state).toMatchObject({ status: 'saved', base: { revision: 200, content: doc('Decisions', 'b0') } });

  // Someone wrote in the meeting on the web: the hub refuses, and the draft waits.
  mockSaveAnswer = () => Promise.reject(new ApiError(409, 'This changed in another place. Choose which version to save.'));
  await act(async () => result.current.edit(doc('mine')));
  await settle();
  expect(result.current.state).toMatchObject({ status: 'conflict', draft: doc('mine') });
  mockLatest = { revision: 300, content: doc('theirs', 'b0'), fromNotes: false };
  mockSaveAnswer = () => Promise.resolve({ revision: 400, content: doc('mine', 'b0'), updatedAt: null });
  await act(async () => result.current.overwrite());
  await settle();
  expect(mockSaves.at(-1)).toEqual({ id: 'm-1', body: { revision: 300, content: doc('mine'), base: doc('theirs', 'b0') } });
  expect(result.current.state.status).toBe('saved');
});
