import type { PageDocument } from '@/dom/page-editor/page-doc';

import { projectVersionOf, saveProjectNotes } from './project-notes';

const mockCalls: { path: string; init: { method?: string; body?: unknown } }[] = [];
let mockAnswer: unknown = null;
jest.mock('../client', () => ({
  ApiError: class extends Error {},
  apiFetch: (path: string, init: { method?: string; body?: unknown; schema?: { parse: (value: unknown) => unknown } }) => {
    mockCalls.push({ path, init });
    return Promise.resolve(init.schema ? init.schema.parse(mockAnswer) : mockAnswer);
  },
}));

const doc = (text: string, blockId?: string): PageDocument => ({ type: 'doc', content: [{ type: 'paragraph', ...(blockId ? { attrs: { blockId } } : {}), content: [{ type: 'text', text }] }] });

test("a project's page: its content, its time as the revision, and older notes only shown read-only", () => {
  expect(projectVersionOf({ content: doc('plan'), notes: 'plan', updatedAt: '2026-12-11T10:00:00.000Z' })).toEqual({ revision: Date.parse('2026-12-11T10:00:00.000Z'), content: doc('plan'), fromNotes: false });
  expect(projectVersionOf({ content: null, notes: 'Older notes', updatedAt: null })).toEqual({ revision: 0, content: null, fromNotes: true });
  // A new project: an empty page, ready to write.
  expect(projectVersionOf({ content: undefined, notes: '  ', updatedAt: undefined })).toEqual({ revision: 0, content: null, fromNotes: false });
});

test('a save sends the page with the content it was made from, and answers with the page as stored', async () => {
  mockCalls.length = 0;
  mockAnswer = { ok: true, project: { content: doc('mine', 'b1'), notes: 'mine', updatedAt: '2026-12-11T11:00:00.000Z' } };
  const saved = await saveProjectNotes('pr-1', { revision: 1, content: doc('mine'), base: doc('before', 'b0') });
  expect(mockCalls).toEqual([{ path: '/api/projects/pr-1', init: expect.objectContaining({ method: 'PATCH', body: { content: doc('mine'), _base: { content: doc('before', 'b0') } } }) }]);
  expect(saved).toEqual({ revision: Date.parse('2026-12-11T11:00:00.000Z'), content: doc('mine', 'b1'), updatedAt: '2026-12-11T11:00:00.000Z' });
});
