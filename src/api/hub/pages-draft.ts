import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useReducer } from 'react';

import type { PageDocument } from '@/dom/page-editor/page-doc';

import { fetchMeetingNotesVersion, isMeetingSaveConflict, meetingConflictVersion, meetingKeys, saveMeetingNotes, type Meeting } from './meetings';
import { fetchPageVersion, isSaveConflict, pageKeys, savePage, type PageTarget, type PageVersion } from './pages';
import { fetchProjectNotesVersion, isProjectSaveConflict, projectConflictVersion, sameSaveValue, saveProjectNotes } from './project-notes';
import { projectKeys, type Project } from './projects';

/**
 * Editing a page: the person's draft, saving it, and what happens when someone else saved first.
 *
 * Saves go one at a time with the revision they were made from. A 409 means the page changed
 * elsewhere: the draft stays, nothing more is saved, and the person chooses to reload (drop the
 * draft) or overwrite (save the draft over the newer version). The draft also survives failed saves.
 * The reducer is pure (`pages-draft.test.ts`); `usePageDraft` runs it against the API.
 */

export type DraftStatus = 'saved' | 'unsaved' | 'saving' | 'conflict' | 'failed';

export type PageDraftState = {
  /** The saved version edits are made from: its revision goes with the next save. */
  base: PageVersion;
  /** The latest edit not yet saved, or null. */
  draft: PageDocument | null;
  /** The edit being saved right now. */
  saving: PageDocument | null;
  status: DraftStatus;
  error: string | null;
  /**
   * The content the editor was last given: the first load, a reload, or a newer version that
   * came in while there were no edits. The person's own saves leave it, so the editor keeps its text.
   */
  loaded: PageDocument | null;
  /** False until the page has loaded. */
  ready: boolean;
  /**
   * Goes up when the content is replaced from the server (first load, reload, a newer version
   * while there are no edits). Use it in the editor's `contentKey`; the person's own saves leave it.
   */
  loads: number;
  /** The newer version a conflict reported (a project's 409 carries it): Reload shows it, Keep mine saves over it. */
  newer: PageVersion | null;
};

export type PageDraftAction =
  | { type: 'loaded'; page: PageVersion }
  | { type: 'edited'; content: PageDocument }
  /** `content` is the draft the request carries, so a newer edit that lands first stays a draft. */
  | { type: 'saveStarted'; content: PageDocument }
  /** `content`: the page as stored (the server may name its blocks): the next save's base. */
  | { type: 'saved'; revision: number; content?: PageDocument | null }
  /** `newer`: the version the server found, when its answer says (a project's); otherwise it is fetched. */
  | { type: 'conflict'; newer?: PageVersion | null }
  | { type: 'failed'; error: string }
  | { type: 'reloaded'; page: PageVersion }
  /** The newest version, which the draft is saved over (its revision, and for a project its content as the base). */
  | { type: 'overwrite'; page: PageVersion }
  | { type: 'retry' }
  /** The editor started again (its web view was reloaded): give it the newest text. */
  | { type: 'remounted' };

const NOT_LOADED: PageVersion = { revision: 0, content: null, fromNotes: false };

export function initialDraft(page: PageVersion | null): PageDraftState {
  return { base: page ?? NOT_LOADED, loaded: page?.content ?? null, draft: null, saving: null, status: 'saved', error: null, ready: Boolean(page), loads: page ? 1 : 0, newer: null };
}

export function pageDraftReducer(state: PageDraftState, action: PageDraftAction): PageDraftState {
  switch (action.type) {
    case 'loaded':
      if (!state.ready) return { ...state, base: action.page, loaded: action.page.content, ready: true, loads: state.loads + 1 };
      // A refetch while the person has edits keeps them: the next save finds out about a conflict.
      if (state.draft || state.saving || state.status === 'conflict') return state;
      // An older or the same version (a late refetch, the echo of our own save) changes nothing.
      if (action.page.revision <= state.base.revision) return state;
      // A newer version with the same text (a project renamed elsewhere): the editor keeps what it shows.
      if (sameSaveValue(action.page.content, state.base.content)) return { ...state, base: action.page };
      return { ...state, base: action.page, loaded: action.page.content, status: 'saved', error: null, loads: state.loads + 1 };
    case 'edited':
      return { ...state, draft: action.content, status: state.status === 'saving' || state.status === 'conflict' ? state.status : 'unsaved', error: state.status === 'conflict' ? state.error : null };
    case 'saveStarted':
      if (state.saving || state.status === 'conflict') return state;
      return { ...state, saving: action.content, draft: state.draft === action.content ? null : state.draft, status: 'saving', error: null };
    case 'saved': {
      if (!state.saving) return state;
      const base = { revision: action.revision, content: action.content ?? state.saving, fromNotes: false };
      return { ...state, base, saving: null, status: state.draft ? 'unsaved' : 'saved', error: null };
    }
    case 'conflict':
      // Keep the newest edit: what was being saved, unless the person typed more since.
      return { ...state, draft: state.draft ?? state.saving, saving: null, status: 'conflict', error: 'This page changed in another place.', newer: action.newer ?? null };
    case 'failed':
      return { ...state, draft: state.draft ?? state.saving, saving: null, status: 'failed', error: action.error };
    case 'reloaded':
      return { base: action.page, loaded: action.page.content, draft: null, saving: null, status: 'saved', error: null, ready: true, loads: state.loads + 1, newer: null };
    case 'overwrite':
      // Save the draft over the newer version: the next save is made from it (its revision, its content).
      if (!state.draft) return { ...state, base: action.page, status: 'saved', error: null, newer: null };
      return { ...state, base: action.page, status: 'unsaved', error: null, newer: null };
    case 'retry':
      return state.status === 'failed' && state.draft ? { ...state, status: 'unsaved', error: null } : state;
    case 'remounted':
      if (!state.ready) return state;
      return { ...state, loaded: state.draft ?? state.saving ?? state.base.content, loads: state.loads + 1 };
  }
}

/** True when the next save can start now. */
export const canSave = (state: PageDraftState) => Boolean(state.draft) && !state.saving && state.status !== 'conflict';

/**
 * Edits from the editor (`onChange`) save as they come, one save at a time. `page` is the
 * loaded page (memoised; `pageVersionOf` of the query's data); while it is loading, pass null.
 * `hold`: the person is typing, so a newer version from elsewhere waits until they stop (with
 * edits by then, it never replaces them: the next save finds the conflict).
 */
export function usePageDraft(target: PageTarget, page: PageVersion | null, { hold = false }: { hold?: boolean } = {}) {
  const client = useQueryClient();
  const [state, dispatch] = useReducer(pageDraftReducer, page, initialDraft);
  const ready = state.ready;

  // Also when a save settles: a newer version that came in while the person had edits is loaded once they have none.
  const status = state.status;
  useEffect(() => {
    if (page && (!hold || !ready)) dispatch({ type: 'loaded', page });
  }, [page, hold, ready, status]);

  const save = useCallback(
    async (current: PageDraftState) => {
      if (!canSave(current) || !current.draft) return;
      const body = { revision: current.base.revision, content: current.draft };
      dispatch({ type: 'saveStarted', content: body.content });
      try {
        // The same as its base (a typo typed and taken back, an offline edit undone): the server would skip a project's
        // or a meeting's save and answer with whatever is stored now, which the editor never got, and the next edit would
        // save over it. So nothing is sent; a newer version waiting is loaded now that there are no edits.
        if ((target.kind === 'project' || target.kind === 'meeting') && sameSaveValue(body.content, current.base.content)) {
          dispatch({ type: 'saved', revision: current.base.revision, content: current.base.content });
          return;
        }
        if (target.kind === 'meeting') {
          const saved = await saveMeetingNotes(target.id, { ...body, base: current.base.content });
          dispatch({ type: 'saved', revision: saved.revision, content: saved.content });
          client.setQueryData<Meeting>(meetingKeys.detail(target.id), (old) => (old ? { ...old, session: { ...old.session, content: saved.content, updatedAt: saved.updatedAt } } : old));
          return;
        }
        if (target.kind === 'project') {
          const saved = await saveProjectNotes(target.id, { ...body, base: current.base.content });
          dispatch({ type: 'saved', revision: saved.revision, content: saved.content });
          client.setQueryData<Project>(projectKeys.detail(target.id), (old) =>
            old ? { ...old, content: saved.content, contentUnreadable: undefined, updatedAt: saved.updatedAt, ...(saved.notes === undefined ? {} : { notes: saved.notes }) } : old,
          );
          return;
        }
        const saved = await savePage({ kind: target.kind, id: target.id }, body);
        dispatch({ type: 'saved', revision: saved.revision });
        // The cached page is now this version, so opening it again starts from it.
        client.setQueryData<{ revision: number; content: PageDocument | null }>(pageKeys.page(target), (old) =>
          old ? { ...old, revision: saved.revision, content: body.content } : old,
        );
        void client.invalidateQueries({ queryKey: pageKeys.directories() });
      } catch (error) {
        if (target.kind === 'meeting') {
          if (isMeetingSaveConflict(error)) dispatch({ type: 'conflict', newer: meetingConflictVersion(error) });
          else dispatch({ type: 'failed', error: error instanceof Error ? error.message : 'Saving failed.' });
        } else if (target.kind === 'project' ? isProjectSaveConflict(error) : isSaveConflict(error)) dispatch({ type: 'conflict', newer: projectConflictVersion(error) });
        else dispatch({ type: 'failed', error: error instanceof Error ? error.message : 'Saving failed.' });
      }
    },
    [client, target],
  );

  // Save whenever there is a draft and nothing else is saving (including edits made during a save).
  useEffect(() => {
    if (state.status === 'unsaved' && canSave(state)) void save(state);
  }, [state, save]);

  const edit = useCallback((content: PageDocument) => dispatch({ type: 'edited', content }), []);

  /** The newer version a conflict met: the one its answer carried, or fetched. Null (and the draft kept, as a failed save) when it cannot be fetched. */
  const newer = state.newer;
  const newest = useCallback(async () => {
    if (newer) return newer;
    try {
      return await fetchVersion(target);
    } catch (error) {
      dispatch({ type: 'failed', error: error instanceof Error ? `Couldn't get the newer version. ${error.message}` : "Couldn't get the newer version." });
      return null;
    }
  }, [newer, target]);

  /** Drop the draft and load the newer version. */
  const reload = useCallback(async () => {
    const latest = await newest();
    if (!latest) return;
    dispatch({ type: 'reloaded', page: latest });
    void client.invalidateQueries({ queryKey: target.kind === 'project' ? projectKeys.detail(target.id) : target.kind === 'meeting' ? meetingKeys.detail(target.id) : pageKeys.page(target) });
  }, [client, newest, target]);

  /** Save the draft over the newer version. */
  const overwrite = useCallback(async () => {
    const latest = await newest();
    if (latest) dispatch({ type: 'overwrite', page: latest });
  }, [newest]);

  /** Try a failed save again. */
  const retry = useCallback(() => dispatch({ type: 'retry' }), []);

  /** The editor started again after its first start: hand it the newest text. */
  const remounted = useCallback(() => dispatch({ type: 'remounted' }), []);

  return { state, edit, reload, overwrite, retry, remounted };
}

/** The newest version of the page: a page's or a task's from the pages routes, a project's or a meeting's from its own. */
function fetchVersion(target: PageTarget): Promise<PageVersion> {
  if (target.kind === 'project') return fetchProjectNotesVersion(target.id);
  if (target.kind === 'meeting') return fetchMeetingNotesVersion(target.id);
  return fetchPageVersion({ kind: target.kind, id: target.id });
}
