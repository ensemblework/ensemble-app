import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';
import type { AgentKind } from '@/components/avatar';
import { mockLiveWork } from '@/mocks/today';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';
import { agentKindOf } from './decisions-view';
import { todayKeys } from './today';

/**
 * Today, Agents at work: how many runs are running and queued now, the agents
 * running them and the computer they run on. Server: `GET /api/workspace?live=1`
 * (`apps/hub-api/src/routes/agents.ts`), the board's live runs. "Need you" is
 * `shell.needsMe`. A space without the workspace module answers 404: nothing runs.
 * The hub sends `workspace` when a run is queued, starts or ends.
 */

const JobSchema = z.object({ id: z.string(), provider: z.string().nullable().optional(), deviceName: z.string().nullable().optional() }).loose();
const LiveWorkSchema = z
  .object({
    running: z.array(JobSchema).catch([]),
    queued: z.array(JobSchema).catch([]),
    waiting: z.array(JobSchema).optional().catch([]),
  })
  .loose();
export type LiveWork = z.infer<typeof LiveWorkSchema>;

export type WorkGlance = {
  running: number;
  queued: number;
  /** Up to three agents, the busiest first. */
  agents: AgentKind[];
  /** The computer most of them run on, if any. */
  computer: string | null;
};

const EMPTY: LiveWork = { running: [], queued: [], waiting: [] };

export const workKeys = { live: [...todayKeys.all, 'work'] as const };

export function useLiveWork() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  return useQuery({
    queryKey: workKeys.live,
    enabled: config.useMocks || signedIn,
    queryFn: ({ signal }) =>
      config.useMocks
        ? Promise.resolve(mockLiveWork)
        : apiFetch('/api/workspace?live=1', { schema: LiveWorkSchema, signal }).catch((error: unknown) => {
            if (error instanceof ApiError && error.status === 404) return EMPTY;
            throw error;
          }),
    select: workGlance,
    // `workspace` events refresh it; the poll covers a dropped stream.
    refetchInterval: config.useMocks ? false : 60_000,
  });
}

function mostCommon<T>(values: readonly T[]): T[] {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([value]) => value);
}

export function workGlance(work: LiveWork): WorkGlance {
  const jobs = [...work.running, ...(work.waiting ?? []), ...work.queued];
  const agents = mostCommon(jobs.map((job) => agentKindOf(job.provider)).filter((agent): agent is AgentKind => agent !== null)).slice(0, 3);
  const computer = mostCommon(jobs.map((job) => job.deviceName?.trim()).filter((name): name is string => Boolean(name)))[0] ?? null;
  return { running: work.running.length, queued: work.queued.length, agents, computer };
}
