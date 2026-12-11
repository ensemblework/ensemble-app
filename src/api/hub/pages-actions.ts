import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { boardKeys } from './boards';
import { labelKeys } from './labels';
import { pageKeys, type PageOrTaskTarget } from './pages';
import { taskKeys } from './pages-task';

/**
 * The page menu's actions that change where a page is or make a new one, as on the web's page
 * menu (`pageMenu` and `PageBoardPicker` in hub-web): Duplicate and Move to board. Delete is
 * `pages-delete.ts`. Server, in ensemblework/ensemble: `apps/hub-api/src/pages/version-routes.ts`
 * (`POST /api/pages/:id/duplicate`) and `routes/page-boards.ts` (`PUT /api/pages/:kind/:id/board`).
 */

const DuplicatedSchema = z.object({ page: z.object({ id: z.string(), title: z.string() }).loose() });

/**
 * `POST /api/pages/:id/duplicate`: a copy of a page of its own ("Copy of …", same parent and
 * labels, on no board). A task's page cannot be duplicated (the server refuses it).
 */
export function useDuplicatePage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (pageId: string) => {
      if (config.useMocks) return { id: `pg-copy-${Date.now().toString(36)}`, title: 'Copy of the page' };
      const { page } = await apiFetch(`/api/pages/${encodeURIComponent(pageId)}/duplicate`, { method: 'POST', body: {}, schema: DuplicatedSchema });
      return page;
    },
    onSettled: () => client.invalidateQueries({ queryKey: pageKeys.directories() }),
  });
}

/**
 * Where a page goes: a custom board's column, or off every custom board (`boardId: null`): an
 * independent page, or for a task the Ensemble board only.
 */
export type BoardPlace = { boardId: string; columnId: string } | { boardId: null; columnId: null };

/**
 * `PUT /api/pages/:kind/:id/board { boardId, columnId }`. Moving a task to a custom board
 * organises its page there; its status and agent runs stay as they are.
 */
export function useMoveToBoard(target: PageOrTaskTarget) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (place: BoardPlace) => {
      if (config.useMocks) return;
      await apiFetch(`/api/pages/${target.kind}/${encodeURIComponent(target.id)}/board`, { method: 'PUT', body: place });
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: boardKeys.all });
      void client.invalidateQueries({ queryKey: pageKeys.directories() });
      // Labels belong to a board: the item's label list and colours change with it.
      void client.invalidateQueries({ queryKey: labelKeys.item(target.kind, target.id) });
      if (target.kind === 'task') void client.invalidateQueries({ queryKey: taskKeys.detail(target.id) });
    },
  });
}
