import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * Delete a page or a task's page: both go to Ensemble's Trash, with Undo.
 * Server: `DELETE /api/tasks/:id` (a task and its page; returns `undoEntryId`)
 * and `POST /api/pages/delete-many {pageIds}` (standalone pages and the pages
 * nested under them; returns `undoEntryId`). Undo: `POST /api/undo {entryId}`.
 *
 * Shared by the page screen (••• → Delete) and the board (drag to the bin).
 * Callers invalidate their own list queries in `onDeleted`.
 */
export type DeleteTarget = { kind: 'task' | 'page'; id: string };

const UndoSchema = z.object({ undoEntryId: z.string().nullable().optional() }).loose();

export async function deletePageOrTask(target: DeleteTarget): Promise<{ undoEntryId: string | null }> {
  if (config.useMocks) return { undoEntryId: null };
  const result =
    target.kind === 'task'
      ? await apiFetch(`/api/tasks/${encodeURIComponent(target.id)}`, { method: 'DELETE', schema: UndoSchema })
      : await apiFetch('/api/pages/delete-many', { method: 'POST', body: { pageIds: [target.id] }, schema: UndoSchema });
  return { undoEntryId: result.undoEntryId ?? null };
}

export async function undoDelete(entryId: string): Promise<void> {
  if (config.useMocks) return;
  await apiFetch('/api/undo', { method: 'POST', body: { entryId } });
}

export function useDeletePageOrTask(onDeleted?: (target: DeleteTarget, undoEntryId: string | null) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (target: DeleteTarget) => deletePageOrTask(target),
    onSuccess: ({ undoEntryId }, target) => {
      onDeleted?.(target, undoEntryId);
      void client.invalidateQueries();
    },
  });
}
