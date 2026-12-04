import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';
import { mockWaitingTasks } from '@/mocks/needs-me';

import { apiFetch } from '../client';
import { config } from '../config';
import { decisionKeys } from './decisions';

/**
 * Needs me: board tasks that are blocked and wait for the person. Server:
 * `GET /api/tasks?needsMe=true` (`routes/tasks.ts`, `lib/needs-me.ts`
 * `waitingTaskIds`), the same tasks `GET /api/shell` counts as `waitingTasks`.
 * The phone lists them so its count matches the badge; they are answered on
 * the board.
 */

const WaitingTaskSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    status: z.string(),
    updatedAt: z.string(),
    /** What the task waits on, when the agent asked (`{ question }`). */
    blockedQuestion: z.unknown().optional(),
  })
  .loose();
export type WaitingTask = z.infer<typeof WaitingTaskSchema>;

const WaitingTasksSchema = z.object({ tasks: z.array(WaitingTaskSchema) }).loose();

export const waitingKeys = { all: [...decisionKeys.all, 'waiting'] as const };

export function useWaitingTasks() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  return useQuery({
    queryKey: waitingKeys.all,
    enabled: config.useMocks || signedIn,
    queryFn: ({ signal }) =>
      config.useMocks ? Promise.resolve(mockWaitingTasks) : apiFetch('/api/tasks?needsMe=true', { schema: WaitingTasksSchema, signal }).then((r) => r.tasks),
    refetchInterval: config.useMocks ? false : 30_000,
  });
}

/** The question a blocked task waits on, if the agent left one. */
export function blockedQuestion(task: WaitingTask): string | null {
  const value = task.blockedQuestion;
  if (typeof value === 'string') return value.trim() || null;
  if (value && typeof value === 'object' && 'question' in value && typeof value.question === 'string') return value.question.trim() || null;
  return null;
}
