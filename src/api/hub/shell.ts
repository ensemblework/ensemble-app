import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';
import { mockNodeCards } from '@/mocks/needs-me';
import { mockShell } from '@/mocks/today';
import { personInitials } from '@/utils/person-avatar';

import { apiFetch } from '../client';
import { config } from '../config';
import { useDismissedApply } from './decisions-apply';
import { mockNeedsMeCount, useMockNeedsMe } from './decisions-mock';

/**
 * App chrome counts: the Agents tab badge, Today's "waiting on you" banner.
 * Server: `GET /api/shell` in `apps/hub-api/src/routes/views.ts`.
 * Mock mode counts what is left in Needs me's mock store (`decisions-mock.ts`),
 * so an answer there takes the badge and the banner down too.
 */
export const ShellSchema = z
  .object({
    /** Everything Needs me holds: the badge and Today's banner. */
    needsMe: z.number(),
    nodeApprovals: z.number().optional(),
    verificationRequired: z.boolean().optional(),
    /** The space's optional modules, comma separated (`diagrams,drawings,…`); null or absent for none. */
    modules: z.string().nullable().optional(),
    /** Who the key belongs to. Sign-in rejects a body that lacks this. */
    user: z
      .object({
        id: z.string(),
        email: z.string(),
        name: z.string(),
        /** The picture avatar chosen in Ensemble (`dots.3.teal.hills`); null shows initials. */
        avatar: z.string().nullable().optional(),
      })
      .loose(),
  })
  .loose();
export type Shell = z.infer<typeof ShellSchema>;

export const shellKeys = { all: ['shell'] as const };

const NONE: readonly string[] = [];

export function useShell() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  const answered = useMockNeedsMe((s) => (config.useMocks ? s.answered : NONE));
  const hidden = useDismissedApply((s) => (config.useMocks ? s.ids : NONE));
  return useQuery({
    queryKey: shellKeys.all,
    enabled: config.useMocks || signedIn,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockShell) : apiFetch('/api/shell', { schema: ShellSchema, signal })),
    select: config.useMocks ? (shell: Shell): Shell => ({ ...shell, needsMe: mockNeedsMeCount(answered, hidden), nodeApprovals: mockNodeCards.approvals.filter((card) => !answered.includes(card.id)).length }) : undefined,
    // Needs me also polls, in case the stream drops. The interval pauses in the background.
    refetchInterval: config.useMocks ? false : 30_000,
  });
}

/** Who is signed in, for the avatar: name, email, picture id and initials ("AS"). */
export type Me = { name: string; email: string; avatar: string | null; initials: string };

export function meOf(shell: Shell | undefined): Me | null {
  if (!shell) return null;
  const { name, email, avatar } = shell.user;
  return { name, email, avatar: avatar ?? null, initials: personInitials(name, email) || 'A' };
}

/** The signed-in person from `GET /api/shell`; null until it loads. */
export function useMe(): Me | null {
  const { data } = useShell();
  return meOf(data);
}

/** Whether the space has an optional module (the web's `hasModule`: a comma-separated list). */
export function hasModule(modules: string | null | undefined, id: string): boolean {
  return (modules ?? '').split(',').some((part) => part.trim() === id);
}

/**
 * Whether the space has `id` on. False until the shell has loaded: an area that needs a module stays out of
 * sight rather than showing and failing.
 */
export function useModuleOn(id: string): boolean {
  const { data } = useShell();
  return hasModule(data?.modules, id);
}
