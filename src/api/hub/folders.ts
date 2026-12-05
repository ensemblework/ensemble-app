import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { boardKeys } from './boards';
import { pageKeys, type DirectoryPage } from './pages';
import { deletePageOrTask, type DeleteTarget } from './pages-delete';
import { taskKeys } from './pages-task';
import { descendantIds } from './pages-tree';

/**
 * Pages as folders. Ensemble has no folder record: a page with pages inside it is the folder, as
 * on the web's page tree. These change the tree from the Pages tab (long-press menus, a folder's
 * +): a named page in a folder, rename, move to another folder, put on a board, and Trash.
 * Each change shows in the page directory at once and goes back if the server refuses.
 *
 * Server, in ensemblework/ensemble: `POST /api/pages {title, parentId}`, `PATCH /api/pages/:id` or
 * `PATCH /api/tasks/:id {title}`, `PUT /api/pages/:kind/:id/board`, and moving through the bridge
 * (`POST /api/bridge/act/hub_move_page`, the tool the web's assistant and editors use; the phone's
 * `mobile` key may run it): the API has no plain route for a page's parent yet.
 */

const CreatedPageSchema = z.object({ page: z.object({ id: z.string(), title: z.string() }).loose() });
const MovedSchema = z.object({ ok: z.boolean() }).loose();

type DirectorySnapshot = [readonly unknown[], DirectoryPage[] | undefined][];

/** Changes every cached directory list (the tree and any search) and returns them as they were. */
function patchDirectories(client: ReturnType<typeof useQueryClient>, change: (pages: DirectoryPage[]) => DirectoryPage[]): DirectorySnapshot {
  const saved = client.getQueriesData<DirectoryPage[]>({ queryKey: pageKeys.directories() });
  for (const [key, pages] of saved) if (pages) client.setQueryData(key, change(pages));
  return saved;
}

function restore(client: ReturnType<typeof useQueryClient>, saved: DirectorySnapshot | undefined) {
  for (const [key, pages] of saved ?? []) client.setQueryData(key, pages);
}

function refresh(client: ReturnType<typeof useQueryClient>) {
  if (config.useMocks) return;
  void client.invalidateQueries({ queryKey: pageKeys.directories() });
  void client.invalidateQueries({ queryKey: boardKeys.all });
}

/** A new, named page: at the top level, or inside a page (`parentId`, its folder). */
export function useCreateNamedPage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ title, parentId }: { title: string; parentId?: string | null }): Promise<{ id: string; title: string }> => {
      if (config.useMocks) return { id: `pg-new-${Date.now().toString(36)}`, title };
      const { page } = await apiFetch('/api/pages', { method: 'POST', body: { title, ...(parentId ? { parentId } : {}) }, schema: CreatedPageSchema });
      return { id: page.id, title: page.title };
    },
    onSuccess: (page, { parentId }) => {
      const now = new Date().toISOString();
      patchDirectories(client, (pages) => [{ id: page.id, kind: 'page', title: page.title, parentId: parentId ?? null, board: null, updatedAt: now, createdAt: now }, ...pages]);
    },
    onSettled: () => refresh(client),
  });
}

export type RenameInput = { target: { kind: 'page' | 'task'; id: string }; title: string };

/** Renames a page, or a task (its page's title is the task's). */
export function useRenameItem() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ target, title }: RenameInput) => {
      if (config.useMocks) return;
      const path = target.kind === 'page' ? `/api/pages/${encodeURIComponent(target.id)}` : `/api/tasks/${encodeURIComponent(target.id)}`;
      await apiFetch(path, { method: 'PATCH', body: { title } });
    },
    onMutate: ({ target, title }) => patchDirectories(client, (pages) => pages.map((page) => (page.id === target.id ? { ...page, title } : page))),
    onError: (_error, _input, saved) => restore(client, saved),
    onSettled: (_result, _error, { target }) => {
      if (config.useMocks) return;
      refresh(client);
      void client.invalidateQueries({ queryKey: pageKeys.page(target) });
      if (target.kind === 'task') void client.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}

/** Moves a page of its own into another page (its folder), or to the top level (`parentId` null). */
export function useMovePage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ pageId, parentId }: { pageId: string; parentId: string | null }) => {
      if (config.useMocks) return;
      await apiFetch('/api/bridge/act/hub_move_page', { method: 'POST', body: { input: { pageId, parentId } }, schema: MovedSchema });
    },
    onMutate: ({ pageId, parentId }) => patchDirectories(client, (pages) => pages.map((page) => (page.id === pageId ? { ...page, parentId } : page))),
    onError: (_error, _input, saved) => restore(client, saved),
    onSettled: (_result, _error, { pageId }) => {
      refresh(client);
      if (!config.useMocks) void client.invalidateQueries({ queryKey: pageKeys.page({ kind: 'page', id: pageId }) });
    },
  });
}

/**
 * Puts a page (or a task's page) on a custom board, in the column given (the board's first when
 * the caller picks no column), or takes it off its board (`board` null).
 */
export function usePutOnBoard() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ target, board }: { target: { kind: 'page' | 'task'; id: string }; board: { id: string; title: string; columnId: string } | null }) => {
      if (config.useMocks) return;
      await apiFetch(`/api/pages/${target.kind}/${encodeURIComponent(target.id)}/board`, {
        method: 'PUT',
        body: { boardId: board?.id ?? null, columnId: board?.columnId ?? null, beforeId: null, afterId: null },
      });
    },
    onMutate: ({ target, board }) =>
      patchDirectories(client, (pages) =>
        pages.map((page) =>
          page.id === target.id ? { ...page, board: board ? { id: board.id, title: board.title } : target.kind === 'task' ? { id: 'ensemble', title: 'Ensemble board' } : null } : page,
        ),
      ),
    onError: (_error, _input, saved) => restore(client, saved),
    onSettled: () => refresh(client),
  });
}

/**
 * A page and the pages inside it, or a task and its page, to Ensemble's Trash (the shared
 * `deletePageOrTask`). They leave the tree at once; `undoEntryId` brings them back.
 */
export function useTrashItem() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (target: DeleteTarget) => deletePageOrTask(target),
    onMutate: (target) =>
      patchDirectories(client, (pages) => {
        const gone = target.kind === 'page' ? descendantIds(pages, target.id) : new Set<string>();
        gone.add(target.id);
        return pages.filter((page) => !gone.has(page.id));
      }),
    onError: (_error, _target, saved) => restore(client, saved),
    onSettled: () => {
      if (config.useMocks) return;
      refresh(client);
      void client.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}
