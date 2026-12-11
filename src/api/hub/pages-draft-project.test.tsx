import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { PageDocument } from '@/dom/page-editor/page-doc';

import { ApiError } from '../client';
import type { PageVersion } from './pages';
import { usePageDraft } from './pages-draft';

/** A project's page saves through the project's own route, made from the content it was edited from. */

const mockSaves: { id: string; body: { revision: number; content: PageDocument; base: PageDocument | null } }[] = [];
let mockSaveAnswer: () => Promise<unknown> = () => Promise.resolve(null);
let mockLatest: PageVersion | null = null;
jest.mock('./project-notes', () => ({
  saveProjectNotes: (id: string, body: { revision: number; content: PageDocument; base: PageDocument | null }) => {
    mockSaves.push({ id, body });
    return mockSaveAnswer();
  },
  fetchProjectNotesVersion: () => Promise.resolve(mockLatest),
}));

const doc = (text: string, blockId?: string): PageDocument => ({ type: 'doc', content: [{ type: 'paragraph', ...(blockId ? { attrs: { blockId } } : {}), content: [{ type: 'text', text }] }] });
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));

test("a project's page saves through the project, from its base; a conflict waits for Keep mine, which saves from the newest", async () => {
  const target = { kind: 'project' as const, id: 'pr-1' };
  const first: PageVersion = { revision: 100, content: doc('plan', 'b0'), fromNotes: false };
  mockSaveAnswer = () => Promise.resolve({ revision: 200, content: doc('plan, more', 'b0'), updatedAt: null });
  const { result } = await renderHook(() => usePageDraft(target, first), { wrapper });
  await act(async () => result.current.edit(doc('plan, more')));
  await settle();
  expect(mockSaves).toEqual([{ id: 'pr-1', body: { revision: 100, content: doc('plan, more'), base: doc('plan', 'b0') } }]);
  // The next save is made from the page as stored (the server named its block).
  expect(result.current.state).toMatchObject({ status: 'saved', base: { revision: 200, content: doc('plan, more', 'b0') } });

  // Someone else changed it: the server refuses, and the draft waits.
  mockSaveAnswer = () => Promise.reject(new ApiError(409, 'This project changed in another place.'));
  await act(async () => result.current.edit(doc('mine')));
  await settle();
  expect(result.current.state).toMatchObject({ status: 'conflict', draft: doc('mine') });
  // Keep mine: the newest version becomes the base, and the draft saves over it.
  mockLatest = { revision: 300, content: doc('theirs', 'b0'), fromNotes: false };
  mockSaveAnswer = () => Promise.resolve({ revision: 400, content: doc('mine', 'b0'), updatedAt: null });
  await act(async () => result.current.overwrite());
  await settle();
  expect(mockSaves.at(-1)).toEqual({ id: 'pr-1', body: { revision: 300, content: doc('mine'), base: doc('theirs', 'b0') } });
  expect(result.current.state.status).toBe('saved');
});
