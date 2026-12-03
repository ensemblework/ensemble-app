import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';
import { mockShell } from '@/mocks/today';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * App chrome counts: the Agents tab badge, Today's "waiting on you" banner.
 * Server: `GET /api/shell` in `apps/hub-api/src/routes/views.ts`.
 */
export const ShellSchema = z
  .object({
    /** Everything Needs me holds: the badge and Today's banner. */
    needsMe: z.number(),
    nodeApprovals: z.number().optional(),
    verificationRequired: z.boolean().optional(),
    /** Who the key belongs to. Sign-in rejects a body that lacks this. */
    user: z
      .object({
        id: z.string(),
        email: z.string(),
        name: z.string(),
      })
      .loose(),
  })
  .loose();
export type Shell = z.infer<typeof ShellSchema>;

export const shellKeys = { all: ['shell'] as const };

export function useShell() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  return useQuery({
    queryKey: shellKeys.all,
    enabled: config.useMocks || signedIn,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockShell) : apiFetch('/api/shell', { schema: ShellSchema, signal })),
    // Needs me also polls, in case the stream drops. The interval pauses in the background.
    refetchInterval: config.useMocks ? false : 30_000,
  });
}
