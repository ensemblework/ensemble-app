import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { mockDecisions } from '@/mocks/needs-me';

/**
 * Needs me: approvals and questions from agents, answered from the phone.
 * Server: `apps/hub-api/src/routes/decisions.ts` and `lib/decisions.ts`
 * (`publicDecision`) in ensemblework/ensemble.
 *
 * This file is the reference pattern for every API module: a zod schema for
 * the fields the app reads (`.loose()` keeps the rest), a fetch function, a
 * query-key factory, and hooks.
 */

export const DecisionSchema = z
  .object({
    id: z.string(),
    source: z.string(),
    event: z.string(),
    toolName: z.string().nullable(),
    title: z.string(),
    cwd: z.string().nullable(),
    canAnswer: z.boolean(),
    status: z.string(),
    requestedAt: z.string(),
    expiresAt: z.string(),
  })
  .loose();
export type Decision = z.infer<typeof DecisionSchema>;

const DecisionListSchema = z.object({ decisions: z.array(DecisionSchema) });

export const decisionKeys = {
  all: ['decisions'] as const,
  pending: () => [...decisionKeys.all, 'pending'] as const,
};

export function fetchPendingDecisions(signal?: AbortSignal) {
  return apiFetch('/api/decisions?surface=hub', { schema: DecisionListSchema, signal }).then((r) => r.decisions);
}

export function usePendingDecisions() {
  return useQuery({
    queryKey: decisionKeys.pending(),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockDecisions) : fetchPendingDecisions(signal)),
    // The web polls Needs me every 30 s as well as listening to live events.
    refetchInterval: 30_000,
  });
}

export type DecideInput = {
  id: string;
  decision: 'allow' | 'deny';
  scope?: 'once' | 'session' | 'always';
  /** For a question, the picked option or the typed reply. */
  reason?: string;
};

export function useDecide() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: DecideInput) => apiFetch(`/api/decisions/${id}/decide`, { method: 'POST', body: { scope: 'once', ...body } }),
    onSettled: () => client.invalidateQueries({ queryKey: decisionKeys.all }),
  });
}
