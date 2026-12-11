import type { PageDocument } from '@/dom/page-editor/page-doc';

import { ApiError } from '../client';
import { isProjectSaveConflict, projectConflictVersion, projectVersionOf, sameSaveValue, saveProjectNotes } from './project-notes';
import { ProjectSchema } from './projects';

const mockCalls: { path: string; init: { method?: string; body?: unknown } }[] = [];
let mockAnswer: unknown = null;
jest.mock('../client', () => ({
  ApiError: jest.requireActual('../client').ApiError,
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
  // Its Markdown too, so the project screen's preview is the page just saved.
  expect(saved).toEqual({ revision: Date.parse('2026-12-11T11:00:00.000Z'), content: doc('mine', 'b1'), notes: 'mine', updatedAt: '2026-12-11T11:00:00.000Z' });
});

test('the same save value is deep and blind to key order, as the server compares a save with its base', () => {
  const reordered = { content: [{ content: [{ text: 'plan', type: 'text' }], attrs: { blockId: 'b0' }, type: 'paragraph' }], type: 'doc' };
  expect(JSON.stringify(reordered)).not.toBe(JSON.stringify(doc('plan', 'b0')));
  expect(sameSaveValue(doc('plan', 'b0'), reordered)).toBe(true);
  expect(sameSaveValue(doc('plan'), doc('plan.'))).toBe(false);
  expect(sameSaveValue({ a: 1 }, { a: 1, b: undefined })).toBe(false);
  expect(sameSaveValue([1, 2], [2, 1])).toBe(false);
  expect(sameSaveValue(null, {})).toBe(false);
});

const row = { id: 'pr-1', name: 'Launch', summary: '', notes: 'The plan', status: 'active', people: [], repoLinks: [], tasks: [], deliverables: [], updatedAt: '2026-12-11T10:00:00.000Z' };

test("a project whose stored page the phone can't read still loads, its page read-only with the notes", () => {
  for (const content of [{ type: 'doc', content: 'not blocks' }, { type: 'blocks', items: [] }, 'plain text']) {
    const project = ProjectSchema.parse({ ...row, content });
    expect(project).toMatchObject({ id: 'pr-1', name: 'Launch', content: null, contentUnreadable: true });
    expect(projectVersionOf(project)).toEqual({ revision: Date.parse(row.updatedAt), content: null, fromNotes: true, unreadable: true });
  }
  // A server that sends no content at all: the notes, as before.
  const older = ProjectSchema.parse(row);
  expect(older.contentUnreadable).toBeUndefined();
  expect(projectVersionOf(older)).toEqual({ revision: Date.parse(row.updatedAt), content: null, fromNotes: true });
  expect(ProjectSchema.parse({ ...row, content: doc('plan') }).content).toEqual(doc('plan'));
});

test("only a SAVE_CONFLICT 409 is a project's conflict, and it brings the page as the server found it", () => {
  const current = { id: 'pr-1', name: 'Launch', content: doc('theirs', 'b0'), notes: 'theirs', updatedAt: '2026-12-11T12:00:00.000Z' };
  const conflict = new ApiError(409, 'This project changed.', 'SAVE_CONFLICT', { error: 'This project changed.', code: 'SAVE_CONFLICT', current, conflicts: [] });
  expect(isProjectSaveConflict(conflict)).toBe(true);
  expect(projectConflictVersion(conflict)).toEqual({ revision: Date.parse(current.updatedAt), content: doc('theirs', 'b0'), fromNotes: false });
  // A body without the project: the newer version is fetched instead.
  expect(projectConflictVersion(new ApiError(409, 'This project changed.', 'SAVE_CONFLICT', { error: 'This project changed.' }))).toBeNull();
  for (const other of [new ApiError(409, 'Name taken.', 'NAME_TAKEN'), new ApiError(409, 'Busy.'), new ApiError(500, 'Down.', 'SAVE_CONFLICT')]) {
    expect(isProjectSaveConflict(other)).toBe(false);
    expect(projectConflictVersion(other)).toBeNull();
  }
});
