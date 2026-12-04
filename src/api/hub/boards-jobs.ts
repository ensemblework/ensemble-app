import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { mockLiveJobs } from '@/mocks/pages';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * The agent runs going on now, by task: the board card's "Codex is working". Server:
 * `GET /api/workspace?live=1` (`apps/hub-api/src/routes/agents.ts`, the web's Runs board), whose
 * running, waiting and queued jobs each name their task, provider and model.
 */
export const LiveJobSchema = z
  .object({
    taskId: z.string().nullable(),
    status: z.string(),
    provider: z.string().nullable().optional(),
    model: z.string().nullable().optional(),
  })
  .loose();
export type LiveJob = z.infer<typeof LiveJobSchema>;

const WorkspaceSchema = z
  .object({ running: z.array(LiveJobSchema), waiting: z.array(LiveJobSchema), queued: z.array(LiveJobSchema) })
  .loose();

export const liveJobKeys = { all: ['boards', 'live-jobs'] as const };

/** Live jobs by task id. A space without agents (404) has none. */
export function useLiveJobs() {
  return useQuery({
    queryKey: liveJobKeys.all,
    queryFn: async ({ signal }) => {
      if (config.useMocks) return jobsByTask(mockLiveJobs);
      const workspace = await apiFetch('/api/workspace?live=1', { schema: WorkspaceSchema, signal }).catch(() => null);
      return jobsByTask(workspace ? [...workspace.running, ...workspace.waiting, ...workspace.queued] : []);
    },
  });
}

export function jobsByTask(jobs: readonly LiveJob[]): Map<string, LiveJob> {
  const byTask = new Map<string, LiveJob>();
  for (const job of jobs) if (job.taskId && !byTask.has(job.taskId)) byTask.set(job.taskId, job);
  return byTask;
}
