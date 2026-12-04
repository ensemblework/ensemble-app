import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockTaskFor, mockTaskRuns } from '@/mocks/pages';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * A task's properties, for the page of a task (design/05-pages-and-boards/02-page-doc.png:
 * Status, Owner, Priority, Due, Labels, GitHub), and its agent runs for "Codex · working".
 * Server: `apps/hub-api/src/routes/tasks.ts` (`GET /api/tasks/:id`, `serializeTask`) and
 * `routes/board.ts` (`GET /api/tasks/:id/runs`) in ensemblework/ensemble.
 */

export const TaskSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    status: z.string(),
    /** `me`, `agent`, `node` or `unassigned`. */
    owner: z.string(),
    /** `critical`, `p0` (High), `p1` (Medium) or `p2` (Low). */
    priority: z.string(),
    due: z.string().nullable(),
    labels: z.array(z.string()),
    sourceKind: z.string(),
    sourceUrl: z.string().nullable(),
    /** With owner `node`: the node or crew it is with. */
    nodeAssignee: z.object({ name: z.string() }).loose().nullable().optional(),
    /** `keep` when it is pinned to Today (`auto` or `hidden` otherwise). */
    todayFocus: z.string().optional(),
    updatedAt: z.string(),
  })
  .loose();
export type Task = z.infer<typeof TaskSchema>;

export const TaskRunSchema = z
  .object({
    id: z.string(),
    /** Null while the run is still going. */
    outcome: z.string().nullable(),
    requestedModel: z.string().nullable(),
    startedAt: z.string(),
  })
  .loose();
export type TaskRun = z.infer<typeof TaskRunSchema>;

export const taskKeys = {
  all: ['tasks'] as const,
  detail: (id: string) => [...taskKeys.all, id] as const,
  runs: (id: string) => [...taskKeys.all, id, 'runs'] as const,
};

export function useTask(id: string, enabled = true) {
  return useQuery({
    queryKey: taskKeys.detail(id),
    enabled,
    queryFn: ({ signal }) =>
      config.useMocks
        ? Promise.resolve(mockTaskFor(id))
        : apiFetch(`/api/tasks/${encodeURIComponent(id)}`, { schema: z.object({ task: TaskSchema }), signal }).then((r) => r.task),
  });
}

export function useTaskRuns(id: string, enabled = true) {
  return useQuery({
    queryKey: taskKeys.runs(id),
    enabled,
    queryFn: ({ signal }) =>
      config.useMocks
        ? Promise.resolve(id === 't-board-columns' ? mockTaskRuns : [])
        : apiFetch(`/api/tasks/${encodeURIComponent(id)}/runs`, { schema: z.object({ runs: z.array(TaskRunSchema) }), signal }).then((r) => r.runs),
  });
}

const HandOffSchema = z.object({ jobId: z.string(), threadId: z.string().optional() }).loose();
export type HandOff = z.infer<typeof HandOffSchema>;

/**
 * "Hand off to an agent": `POST /api/agent/assign { taskId }`, the web's Assign with the
 * server's defaults (it picks the agent and where it runs). The run then shows in Agents.
 * (`POST /api/agent/handoff` opens an app on the desktop runtime only, so the phone does not use it.)
 */
export function useHandOff() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string): Promise<HandOff> =>
      config.useMocks
        ? Promise.resolve({ jobId: 'job-mock' })
        : apiFetch('/api/agent/assign', { method: 'POST', body: { taskId }, schema: HandOffSchema }),
    onSettled: (_data, _error, taskId) => client.invalidateQueries({ queryKey: taskKeys.detail(taskId) }),
  });
}
