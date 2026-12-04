import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';

/**
 * Whether a request's run has an Agents thread to open. `GET /api/agent/threads/:id`
 * (`apps/hub-api/src/routes/code-threads.ts`) finds only Code threads; a run
 * started from a board task answers 404, and then Needs me offers no "Open thread".
 * Read once per request detail; the thread screen reads the thread itself.
 */

const ThreadSchema = z.object({}).loose();

export const threadCheckKeys = { one: (id: string) => ['needs-me-thread', id] as const };

export function useThreadExists(threadId: string | null) {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  return useQuery({
    queryKey: threadCheckKeys.one(threadId ?? ''),
    enabled: Boolean(threadId) && (config.useMocks || signedIn),
    queryFn: ({ signal }) =>
      config.useMocks
        ? Promise.resolve(true)
        : apiFetch(`/api/agent/threads/${encodeURIComponent(threadId!)}`, { schema: ThreadSchema, signal }).then(
            () => true,
            (error: unknown) => {
              if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return false;
              throw error;
            },
          ),
    staleTime: 5 * 60_000,
  });
}
