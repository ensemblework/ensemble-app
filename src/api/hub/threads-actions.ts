import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { ThreadListSchema, threadKeys, type ThreadSummary } from './threads';
import { mockAgents } from '@/mocks/agents';

/**
 * What the web's Code tab does to a thread, for the phone (ensemblework/ensemble
 * `apps/hub-web/components/code/agent-actions.tsx`): rename, file it under a
 * project, delete it to the Bin (kept 7 days, with Undo), restore it, or
 * delete it for good. Pins stay on the phone (`pinned-threads.ts`).
 *
 * Server: `routes/tasks.ts` (`PATCH /api/tasks/:id {title | projectId}`),
 * `routes/board.ts` (`DELETE /api/tasks/:id` → `{undoEntryId}`),
 * `routes/code-threads.ts` (`GET /api/agent/threads?bin=1`,
 * `POST /api/agent/threads/:id/restore`, `DELETE /api/agent/threads/:id`),
 * `routes/code-projects.ts` (`GET /api/agent/projects`) and `routes/undo.ts`.
 */

export const AgentProjectSchema = z.object({ id: z.string(), name: z.string(), folder: z.string().nullable().optional(), threads: z.number().optional() }).loose();
export type AgentProject = z.infer<typeof AgentProjectSchema>;
const ProjectsSchema = z.object({ projects: z.array(AgentProjectSchema) }).loose();
const DeletedSchema = z.object({ undoEntryId: z.string().nullable().optional() }).loose();

/** Threads in the Bin, newest deletion first. */
export function useThreadBin(enabled: boolean) {
  return useQuery({
    queryKey: threadKeys.bin(),
    enabled,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockAgents.binNow()) : apiFetch('/api/agent/threads?bin=1', { schema: ThreadListSchema, signal }).then((r) => r.threads)),
  });
}

/** The Code tab's projects, to file a thread under. */
export function useAgentProjects(enabled: boolean) {
  return useQuery({
    queryKey: threadKeys.projects(),
    enabled,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockAgents.projects) : apiFetch('/api/agent/projects', { schema: ProjectsSchema, signal }).then((r) => r.projects)),
    staleTime: 60_000,
  });
}

/** Change a thread in the cached list at once; the list is read again after. */
function useListEdit() {
  const client = useQueryClient();
  return {
    async apply(edit: (threads: ThreadSummary[]) => ThreadSummary[]) {
      await client.cancelQueries({ queryKey: threadKeys.list() });
      const before = client.getQueryData<ThreadSummary[]>(threadKeys.list());
      if (before) client.setQueryData<ThreadSummary[]>(threadKeys.list(), edit(before));
      return before;
    },
    restore(before: ThreadSummary[] | undefined) {
      if (before) client.setQueryData(threadKeys.list(), before);
    },
    refresh(id?: string) {
      void client.invalidateQueries({ queryKey: threadKeys.list() });
      void client.invalidateQueries({ queryKey: threadKeys.bin() });
      if (id) void client.invalidateQueries({ queryKey: threadKeys.detail(id) });
    },
  };
}

export function useRenameThread() {
  const list = useListEdit();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => (config.useMocks ? Promise.resolve(mockAgents.rename(id, title)) : apiFetch(`/api/tasks/${id}`, { method: 'PATCH', body: { title } })),
    onMutate: ({ id, title }) => list.apply((threads) => threads.map((thread) => (thread.id === id ? { ...thread, title } : thread))),
    onError: (_error, _input, before) => list.restore(before),
    onSettled: (_result, _error, { id }) => list.refresh(id),
  });
}

/** File a thread under a project, or take it out of one (`project: null`). */
export function useMoveThread() {
  const list = useListEdit();
  return useMutation({
    mutationFn: ({ id, project }: { id: string; project: { id: string; name: string } | null }) =>
      config.useMocks ? Promise.resolve(mockAgents.move(id, project)) : apiFetch(`/api/tasks/${id}`, { method: 'PATCH', body: { projectId: project?.id ?? null } }),
    onMutate: ({ id, project }) => list.apply((threads) => threads.map((thread) => (thread.id === id ? { ...thread, project } : thread))),
    onError: (_error, _input, before) => list.restore(before),
    onSettled: () => list.refresh(),
  });
}

/** Delete to the Bin. Resolves with the Undo entry, when the server gives one. */
export function useDeleteThread() {
  const list = useListEdit();
  return useMutation({
    mutationFn: async (id: string): Promise<string | null> => {
      if (config.useMocks) {
        mockAgents.remove(id);
        return null;
      }
      const result = await apiFetch(`/api/tasks/${id}`, { method: 'DELETE', schema: DeletedSchema });
      return result.undoEntryId ?? null;
    },
    onMutate: (id) => list.apply((threads) => threads.filter((thread) => thread.id !== id && thread.parentId !== id)),
    onError: (_error, _id, before) => list.restore(before),
    onSettled: () => list.refresh(),
  });
}

/** Take a thread back out of the Bin. */
export function useRestoreThread() {
  const list = useListEdit();
  return useMutation({
    mutationFn: (id: string) => (config.useMocks ? Promise.resolve(mockAgents.restore(id)) : apiFetch(`/api/agent/threads/${id}/restore`, { method: 'POST', body: {} })),
    onSettled: (_result, _error, id) => list.refresh(id),
  });
}

/** Delete a thread in the Bin for good. */
export function usePurgeThread() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => (config.useMocks ? Promise.resolve(mockAgents.purge(id)) : apiFetch(`/api/agent/threads/${id}`, { method: 'DELETE' })),
    onMutate: async (id) => {
      await client.cancelQueries({ queryKey: threadKeys.bin() });
      const before = client.getQueryData<ThreadSummary[]>(threadKeys.bin());
      if (before) client.setQueryData<ThreadSummary[]>(threadKeys.bin(), before.filter((thread) => thread.id !== id));
      return before;
    },
    onError: (_error, _id, before) => {
      if (before) client.setQueryData(threadKeys.bin(), before);
    },
    onSettled: () => void client.invalidateQueries({ queryKey: threadKeys.bin() }),
  });
}

/** Undo a delete (`POST /api/undo`), as the web's Undo toast does. */
export function undoDelete(entryId: string): Promise<unknown> {
  return apiFetch('/api/undo', { method: 'POST', body: { entryId } });
}
