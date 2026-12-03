import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { mockShell } from '@/mocks/today';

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
  })
  .loose();
export type Shell = z.infer<typeof ShellSchema>;

export const shellKeys = { all: ['shell'] as const };

export function useShell() {
  return useQuery({
    queryKey: shellKeys.all,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockShell) : apiFetch('/api/shell', { schema: ShellSchema, signal })),
  });
}
