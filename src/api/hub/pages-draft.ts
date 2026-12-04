import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useReducer } from 'react';

import type { PageDocument } from '@/dom/page-editor/page-doc';

import { fetchPageVersion, isSaveConflict, pageKeys, savePage, type PageTarget, type PageVersion } from './pages';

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
};

export type PageDraftAction =
  | { type: 'loaded'; page: PageVersion }
  | { type: 'edited'; content: PageDocument }
  | { type: 'saveStarted' }
  | { type: 'saved'; revision: number }
  | { type: 'conflict' }
  | { type: 'failed'; error: string }
  | { type: 'reloaded'; page: PageVersion }
  | { type: 'overwrite'; revision: number }
  | { type: 'retry' };

const NOT_LOADED: PageVersion = { revision: 0, content: null, fromNotes: false };

export function initialDraft(page: PageVersion | null): PageDraftState {
  return { base: page ?? NOT_LOADED, loaded: page?.content ?? null, draft: null, saving: null, status: 'saved', error: null, ready: Boolean(page), loads: page ? 1 : 0 };
}

export function pageDraftReducer(state: PageDraftState, action: PageDraftAction): PageDraftState {
  switch (action.type) {
    case 'loaded':
      if (!state.ready) return { ...state, base: action.page, loaded: action.page.content, ready: true, loads: state.loads + 1 };
      // A refetch while the person has edits keeps them: the next save finds out about a conflict.
      if (state.draft || state.saving || state.status === 'conflict') return state;
      if (action.page.revision === state.base.revision) return state;
      return { ...state, base: action.page, loaded: action.page.content, status: 'saved', error: null, loads: state.loads + 1 };
    case 'edited':
      return { ...state, draft: action.content, status: state.status === 'saving' || state.status === 'conflict' ? state.status : 'unsaved', error: state.status === 'conflict' ? state.error : null };
    case 'saveStarted':
      if (!state.draft || state.saving || state.status === 'conflict') return state;
      return { ...state, saving: state.draft, draft: null, status: 'saving', error: null };
    case 'saved': {
      if (!state.saving) return state;
      const base = { revision: action.revision, content: state.saving, fromNotes: false };
      return { ...state, base, saving: null, status: state.draft ? 'unsaved' : 'saved', error: null };
    }
    case 'conflict':
      // Keep the newest edit: what was being saved, unless the person typed more since.
      return { ...state, draft: state.draft ?? state.saving, saving: null, status: 'conflict', error: 'This page changed in another place.' };
    case 'failed':
      return { ...state, draft: state.draft ?? state.saving, saving: null, status: 'failed', error: action.error };
    case 'reloaded':
      return { base: action.page, loaded: action.page.content, draft: null, saving: null, status: 'saved', error: null, ready: true, loads: state.loads + 1 };
    case 'overwrite':
      // Save the draft over the newer version: the next save names its revision.
      if (!state.draft) return { ...state, base: { ...state.base, revision: action.revision }, status: 'saved', error: null };
      return { ...state, base: { ...state.base, revision: action.revision }, status: 'unsaved', error: null };
    case 'retry':
      return state.status === 'failed' && state.draft ? { ...state, status: 'unsaved', error: null } : state;
  }
}

/** True when the next save can start now. */
export const canSave = (state: PageDraftState) => Boolean(state.draft) && !state.saving && state.status !== 'conflict';

/**
 * Edits from the editor (`onChange`) save as they come, one save at a time. `page` is the
 * loaded page (memoised; `pageVersionOf` of the query's data); while it is loading, pass null.
 */
export function usePageDraft(target: PageTarget, page: PageVersion | null) {
  const client = useQueryClient();
  const [state, dispatch] = useReducer(pageDraftReducer, page, initialDraft);

  useEffect(() => {
    if (page) dispatch({ type: 'loaded', page });
  }, [page]);

  const save = useCallback(
    async (current: PageDraftState) => {
      if (!canSave(current) || !current.draft) return;
      const body = { revision: current.base.revision, content: current.draft };
      dispatch({ type: 'saveStarted' });
      try {
        const saved = await savePage(target, body);
        dispatch({ type: 'saved', revision: saved.revision });
        void client.invalidateQueries({ queryKey: pageKeys.directories() });
      } catch (error) {
        if (isSaveConflict(error)) dispatch({ type: 'conflict' });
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

  /** Drop the draft and load the newer version. */
  const reload = useCallback(async () => {
    const latest = await fetchPageVersion(target);
    dispatch({ type: 'reloaded', page: latest });
    void client.invalidateQueries({ queryKey: pageKeys.page(target) });
  }, [client, target]);

  /** Save the draft over the newer version. */
  const overwrite = useCallback(async () => {
    const latest = await fetchPageVersion(target);
    dispatch({ type: 'overwrite', revision: latest.revision });
  }, [target]);

  /** Try a failed save again. */
  const retry = useCallback(() => dispatch({ type: 'retry' }), []);

  return { state, edit, reload, overwrite, retry };
}
