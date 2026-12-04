import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';
import { mockDecisions } from '@/mocks/needs-me';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';
import { shellKeys, type Shell } from './shell';

/**
 * Needs me: approvals and questions from agents, answered from the phone.
 * Server: `apps/hub-api/src/routes/decisions.ts` and `lib/decisions.ts`
 * (`publicDecision`), `node/needs-me.ts` (`origin`) in ensemblework/ensemble.
 *
 * This file is the reference pattern for every API module: a zod schema for
 * the fields the app reads (`.loose()` keeps the rest), a fetch function, a
 * query-key factory, and hooks.
 *
 * The Agents area reads `usePendingDecisions` and `useDecide` for its "Needs
 * you" group: keep their signatures.
 */

/** Where a run's request comes from (`SessionOrigin`): the agent, its folder and computer, the thread. */
const OriginSchema = z
  .object({
    agent: z.string().nullable().optional(),
    folder: z.string().nullable().optional(),
    computer: z.string().nullable().optional(),
    task: z.object({ id: z.string(), title: z.string() }).loose().nullable().optional(),
  })
  .loose();
export type DecisionOrigin = z.infer<typeof OriginSchema>;

export const DecisionSchema = z
  .object({
    id: z.string(),
    /** `claude`, `codex`, `cursor`, `copilot`, `other`, or `ensemble` for a run Ensemble started. */
    source: z.string(),
    /** `question` asks for a reply; anything else asks to allow a tool call. */
    event: z.string(),
    toolName: z.string().nullable(),
    title: z.string(),
    /**
     * Free-form: `command`, `options`, `allowCustom`, `multiSelect`, `input`, `taskTitle`, and on a
     * paired computer's request `deviceId`, `deviceName`, `tier`, `confirm`. Read with the helpers
     * in `decisions-view.ts`, never assumed.
     */
    detail: z.record(z.string(), z.unknown()).nullable().catch(null),
    sessionId: z.string().nullable().optional(),
    cwd: z.string().nullable(),
    /** False: someone else in a shared space answers it. It shows, but does not count. */
    canAnswer: z.boolean(),
    status: z.string(),
    requestedAt: z.string(),
    expiresAt: z.string(),
    /** Only with `?surface=hub`, in the account's own space. */
    origin: OriginSchema.nullable().optional().catch(null),
  })
  .loose();
export type Decision = z.infer<typeof DecisionSchema>;

const DecisionListSchema = z.object({ decisions: z.array(DecisionSchema) }).loose();

export const decisionKeys = {
  all: ['decisions'] as const,
  pending: () => [...decisionKeys.all, 'pending'] as const,
};

export function fetchPendingDecisions(signal?: AbortSignal) {
  return apiFetch('/api/decisions?surface=hub', { schema: DecisionListSchema, signal }).then((r) => r.decisions);
}

export function usePendingDecisions() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  return useQuery({
    queryKey: decisionKeys.pending(),
    enabled: config.useMocks || signedIn,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockDecisions) : fetchPendingDecisions(signal)),
    // The web polls Needs me every 30 s as well as listening to live events.
    refetchInterval: config.useMocks ? false : 30_000,
  });
}

export type DecideInput = {
  id: string;
  decision: 'allow' | 'deny';
  scope?: 'once' | 'session' | 'always';
  /** For a question, the picked option or the typed reply. */
  reason?: string;
  /** A paired computer asked to confirm a risky allow: pressing Allow is the confirmation. */
  confirmed?: boolean;
};

type DecideContext = { decisions?: Decision[]; shell?: Shell };

/**
 * Answer one request. The card leaves the list at once (and the Needs me count
 * drops by one); a failure puts both back. A `409` means it was answered or
 * closed elsewhere meanwhile: it stays gone, and the error says so.
 */
export function useDecide() {
  const client = useQueryClient();
  return useMutation<unknown, Error, DecideInput, DecideContext>({
    mutationFn: ({ id, ...body }: DecideInput) =>
      config.useMocks ? Promise.resolve({}) : apiFetch(`/api/decisions/${encodeURIComponent(id)}/decide`, { method: 'POST', body: { scope: 'once', ...body } }),
    onMutate: async ({ id }) => {
      await client.cancelQueries({ queryKey: decisionKeys.pending() });
      const decisions = client.getQueryData<Decision[]>(decisionKeys.pending());
      const shell = client.getQueryData<Shell>(shellKeys.all);
      const answered = decisions?.find((row) => row.id === id);
      if (decisions) client.setQueryData(decisionKeys.pending(), decisions.filter((row) => row.id !== id));
      if (shell && answered?.canAnswer !== false) client.setQueryData(shellKeys.all, { ...shell, needsMe: Math.max(0, shell.needsMe - 1) });
      return { decisions, shell };
    },
    onError: (error, _input, context) => {
      if (isClosedElsewhere(error)) return;
      if (context?.decisions) client.setQueryData(decisionKeys.pending(), context.decisions);
      if (context?.shell) client.setQueryData(shellKeys.all, context.shell);
    },
    onSettled: () => {
      if (config.useMocks) return;
      void client.invalidateQueries({ queryKey: decisionKeys.all });
      void client.invalidateQueries({ queryKey: shellKeys.all });
    },
  });
}

/** Answered or closed somewhere else first: nothing to put back. */
export function isClosedElsewhere(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409;
}
