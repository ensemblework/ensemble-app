import type { PageDocument } from '@/dom/page-editor/page-doc';

import { canSave, initialDraft, pageDraftReducer, type PageDraftAction, type PageDraftState } from './pages-draft';
import type { PageVersion } from './pages';

const mine: PageDocument = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'mine' }] }] };
const doc = (text: string): PageDocument => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const version = (revision: number, text = `rev ${revision}`): PageVersion => ({ revision, content: doc(text), fromNotes: false });
const run = (state: PageDraftState, ...actions: PageDraftAction[]) => actions.reduce(pageDraftReducer, state);

test('loading sets the base once; the content key counts loads', () => {
  let state = initialDraft(null);
  expect(state.ready).toBe(false);
  state = run(state, { type: 'loaded', page: version(0, 'from notes') });
  expect(state).toMatchObject({ ready: true, loads: 1, base: { revision: 0 } });
  // The same version again changes nothing.
  expect(run(state, { type: 'loaded', page: version(0) })).toBe(state);
});

test('an edit saves with the revision it was made from, and a save leaves the content key alone', () => {
  let state = run(initialDraft(version(3)), { type: 'edited', content: doc('a') });
  expect(state.status).toBe('unsaved');
  expect(canSave(state)).toBe(true);
  state = run(state, { type: 'saveStarted', content: state.draft! });
  expect(state).toMatchObject({ status: 'saving', saving: doc('a'), draft: null, base: { revision: 3 } });
  state = run(state, { type: 'saved', revision: 4 });
  expect(state).toMatchObject({ status: 'saved', draft: null, saving: null, base: { revision: 4, content: doc('a') }, loads: 1 });
});

test('edits made during a save are saved next, from the new revision', () => {
  const a = doc('a');
  const state = run(initialDraft(version(3)), { type: 'edited', content: a }, { type: 'saveStarted', content: a }, { type: 'edited', content: doc('ab') });
  expect(state.status).toBe('saving');
  expect(canSave(state)).toBe(false);
  const after = run(state, { type: 'saved', revision: 4 });
  expect(after).toMatchObject({ status: 'unsaved', draft: doc('ab'), base: { revision: 4 } });
  expect(canSave(after)).toBe(true);
});

test('a conflict keeps the newest draft and stops saving until the person chooses', () => {
  let state = run(initialDraft(version(3)), { type: 'edited', content: mine }, { type: 'saveStarted', content: mine }, { type: 'conflict' });
  expect(state).toMatchObject({ status: 'conflict', draft: doc('mine'), saving: null });
  expect(canSave(state)).toBe(false);
  // More typing keeps the conflict until it is resolved.
  state = run(state, { type: 'edited', content: doc('mine, more') });
  expect(state).toMatchObject({ status: 'conflict', draft: doc('mine, more') });
  // A refetch of the newer version does not replace the draft.
  expect(run(state, { type: 'loaded', page: version(5) })).toBe(state);
});

test('overwrite saves the draft over the newer revision', () => {
  const state = run(initialDraft(version(3)), { type: 'edited', content: mine }, { type: 'saveStarted', content: mine }, { type: 'conflict' }, { type: 'overwrite', page: version(5) });
  expect(state).toMatchObject({ status: 'unsaved', draft: doc('mine'), base: { revision: 5 } });
  expect(canSave(state)).toBe(true);
});

test('reload drops the draft and loads the newer version', () => {
  const conflicted = run(initialDraft(version(3)), { type: 'edited', content: mine }, { type: 'saveStarted', content: mine }, { type: 'conflict' });
  const state = run(conflicted, { type: 'reloaded', page: version(5, 'theirs') });
  expect(state).toMatchObject({ status: 'saved', draft: null, base: { revision: 5, content: doc('theirs') }, loads: conflicted.loads + 1 });
});

test('a failed save keeps the draft and can be tried again', () => {
  let state = run(initialDraft(version(3)), { type: 'edited', content: mine }, { type: 'saveStarted', content: mine }, { type: 'failed', error: 'Offline' });
  expect(state).toMatchObject({ status: 'failed', draft: doc('mine'), error: 'Offline' });
  state = run(state, { type: 'retry' });
  expect(state).toMatchObject({ status: 'unsaved', base: { revision: 3 } });
});

test('a newer version from elsewhere replaces the content only when there are no edits', () => {
  const clean = initialDraft(version(3));
  const refreshed = run(clean, { type: 'loaded', page: version(4, 'theirs') });
  expect(refreshed).toMatchObject({ base: { revision: 4 }, loads: 2 });
  const editing = run(clean, { type: 'edited', content: doc('mine') });
  expect(run(editing, { type: 'loaded', page: version(4) })).toBe(editing);
});

test('a save sends the draft it was given; an edit that lands first stays a draft', () => {
  const a = doc('a');
  const ab = doc('ab');
  // The request carries `a`, but `ab` was typed before the save started.
  const state = run(initialDraft(version(3)), { type: 'edited', content: a }, { type: 'edited', content: ab }, { type: 'saveStarted', content: a });
  expect(state).toMatchObject({ saving: a, draft: ab, status: 'saving' });
  expect(run(state, { type: 'saved', revision: 4 })).toMatchObject({ status: 'unsaved', draft: ab, base: { revision: 4, content: a } });
});

test('an older version arriving late never replaces a newer one', () => {
  const saved = run(initialDraft(version(3)), { type: 'edited', content: mine }, { type: 'saveStarted', content: mine }, { type: 'saved', revision: 5 });
  expect(run(saved, { type: 'loaded', page: version(4, 'older') })).toBe(saved);
});

test('a restarted editor gets the newest text, not the text it first opened with', () => {
  const a = doc('a');
  const editing = run(initialDraft(version(3, 'opened')), { type: 'edited', content: a }, { type: 'saveStarted', content: a }, { type: 'saved', revision: 4 }, { type: 'edited', content: doc('abc') });
  const restarted = run(editing, { type: 'remounted' });
  expect(restarted).toMatchObject({ loaded: doc('abc'), loads: editing.loads + 1, draft: doc('abc') });
  const clean = run(initialDraft(version(3)), { type: 'edited', content: a }, { type: 'saveStarted', content: a }, { type: 'saved', revision: 4 });
  expect(run(clean, { type: 'remounted' })).toMatchObject({ loaded: a });
});

test("a save keeps the page as stored as its base (a project's next save is made from it)", () => {
  const stored: PageDocument = { type: 'doc', content: [{ type: 'paragraph', attrs: { blockId: 'b1' }, content: [{ type: 'text', text: 'a' }] }] };
  let state = run(initialDraft(version(3)), { type: 'edited', content: doc('a') }, { type: 'saveStarted', content: doc('a') });
  state = run(state, { type: 'saved', revision: 4, content: stored });
  expect(state.base).toEqual({ revision: 4, content: stored, fromNotes: false });
});

test('a newer version with the same text keeps what the editor shows; Keep mine saves from the newest version', () => {
  const state = run(initialDraft(version(3, 'same')), { type: 'loaded', page: version(5, 'same') });
  expect(state).toMatchObject({ loads: 1, base: { revision: 5 } });
  const conflicted = run(initialDraft(version(3)), { type: 'edited', content: mine }, { type: 'saveStarted', content: mine }, { type: 'conflict' });
  const kept = run(conflicted, { type: 'overwrite', page: version(7, 'theirs') });
  expect(kept).toMatchObject({ status: 'unsaved', draft: mine, base: { revision: 7, content: doc('theirs') } });
});
