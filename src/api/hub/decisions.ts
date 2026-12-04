import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';
import { mockPendingDecisions, useMockNeedsMe } from './decisions-mock';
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
    /** A team role's run: its lead's thread, where the team's asks are answered. */
    lead: z.object({ id: z.string(), title: z.string() }).loose().nullable().optional(),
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

/** Answers being sent: their cards stay hidden, even when a poll brings them back first. */
const decideKey = ['decide'] as const;

export function usePendingDecisions() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  const answering = useMutationState({
    filters: { mutationKey: decideKey, status: 'pending' },
    select: (mutation) => (mutation.state.variables as DecideInput | undefined)?.id ?? '',
  });
  return useQuery({
    queryKey: decisionKeys.pending(),
    enabled: config.useMocks || signedIn,
    // Mock mode: the fixtures less what this session answered (`decisions-mock.ts`).
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockPendingDecisions()) : fetchPendingDecisions(signal)),
    select: answering.length > 0 ? (rows: Decision[]) => rows.filter((row) => !answering.includes(row.id)) : undefined,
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

type DecideContext = { counted: boolean };

/**
 * Answer one request. Its card leaves the list at once (`usePendingDecisions`
 * hides it while the answer is sent) and the Needs me count drops by one. A
 * failure brings back that card and that one count only; a `409` means it was
 * answered or closed elsewhere meanwhile: it stays gone. The list is read again
 * once the last answer in flight has settled, so a quick second answer is not
 * undone by the first one's refresh.
 */
export function useDecide() {
  const client = useQueryClient();
  return useMutation<unknown, Error, DecideInput, DecideContext>({
    mutationKey: decideKey,
    mutationFn: ({ id, ...body }: DecideInput) => {
      if (config.useMocks) {
        // The mock shell counts from the same store, so the badge and Today's banner drop too.
        useMockNeedsMe.getState().answer(id);
        return Promise.resolve({});
      }
      return apiFetch(`/api/decisions/${encodeURIComponent(id)}/decide`, { method: 'POST', body: { scope: 'once', ...body } });
    },
    onMutate: async ({ id }) => {
      await client.cancelQueries({ queryKey: decisionKeys.pending() });
      const answered = client.getQueryData<Decision[]>(decisionKeys.pending())?.find((row) => row.id === id);
      const counted = answered?.canAnswer !== false;
      if (counted) shiftNeedsMe(client, -1);
      return { counted };
    },
    onSuccess: (_result, { id }) => removeDecision(client, id),
    onError: (error, { id }, context) => {
      if (isClosedElsewhere(error)) removeDecision(client, id);
      else if (context?.counted) shiftNeedsMe(client, 1);
    },
    onSettled: () => {
      // Mock mode: the threads read the same store, so a thread that waited on this works on
      // (`threadKeys.all`; threads.ts imports this file).
      if (config.useMocks) void client.invalidateQueries({ queryKey: ['threads'] });
      if (config.useMocks || client.isMutating({ mutationKey: decideKey }) > 1) return;
      void client.invalidateQueries({ queryKey: decisionKeys.all });
      void client.invalidateQueries({ queryKey: shellKeys.all });
    },
  });
}

function removeDecision(client: ReturnType<typeof useQueryClient>, id: string) {
  client.setQueryData<Decision[]>(decisionKeys.pending(), (rows) => rows?.filter((row) => row.id !== id));
}

function shiftNeedsMe(client: ReturnType<typeof useQueryClient>, by: number) {
  client.setQueryData<Shell>(shellKeys.all, (shell) => (shell ? { ...shell, needsMe: Math.max(0, shell.needsMe + by) } : shell));
}

/** Answered or closed somewhere else first: nothing to put back. */
export function isClosedElsewhere(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409;
}
