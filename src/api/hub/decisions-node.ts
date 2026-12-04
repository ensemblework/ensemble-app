import { queryOptions, useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';
import { mockNodeCards } from '@/mocks/needs-me';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';
import { decisionKeys } from './decisions';

/**
 * Needs me: cards Ensemble Node's runs raise for their agents (a sign-in on the
 * computer, captures to check before a preview). Server: `GET /api/node/approvals`
 * in `apps/hub-api/src/node/routes.ts` (`approvalCards` with `hub: true`), the same
 * rows `GET /api/shell` counts as `nodeApprovals`.
 *
 * They are answered on the web (a sign-in or a code is sealed for the computer
 * in the browser), so the phone names them and opens them there.
 */

const NodeCardSchema = z
  .object({
    id: z.string(),
    roomId: z.string(),
    createdAt: z.string().optional(),
    data: z
      .object({
        type: z.string().optional(),
        purpose: z.string().optional(),
        status: z.string().optional(),
        evidence: z.array(z.unknown()).optional(),
      })
      .loose()
      .nullable()
      .catch(null),
    origin: z
      .object({ agent: z.string().nullable().optional(), folder: z.string().nullable().optional(), computer: z.string().nullable().optional() })
      .loose()
      .nullable()
      .optional()
      .catch(null),
  })
  .loose();
export type NodeCard = z.infer<typeof NodeCardSchema>;

const NodeCardsSchema = z.object({ approvals: z.array(NodeCardSchema), nodeUrl: z.string().nullable().optional() }).loose();
export type NodeCards = z.infer<typeof NodeCardsSchema>;

export const nodeCardKeys = { all: [...decisionKeys.all, 'node'] as const };

export function fetchNodeCards(signal?: AbortSignal): Promise<NodeCards> {
  return apiFetch('/api/node/approvals', { schema: NodeCardsSchema, signal }).catch((error: unknown) => {
    // No Ensemble Node for this key (403, 404): nothing to list.
    if (error instanceof ApiError && (error.status === 403 || error.status === 404)) return { approvals: [], nodeUrl: null };
    throw error;
  });
}

/** The list as a query, also for reading it once (a Node chat checks whether Needs me lists a card). */
export const nodeCardsQuery = () =>
  queryOptions({
    queryKey: nodeCardKeys.all,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockNodeCards) : fetchNodeCards(signal)),
  });

export function useNodeCards() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  return useQuery({
    ...nodeCardsQuery(),
    enabled: config.useMocks || signedIn,
    refetchInterval: config.useMocks ? false : 30_000,
  });
}

/** What the card asks for, after the agent's name (as the web's Needs me words it). */
export function nodeCardAsk(card: NodeCard): string {
  const data = card.data ?? {};
  const captures = Array.isArray(data.evidence) ? data.evidence.length : 0;
  if (data.type === 'media_preview') return captures > 1 ? `Has ${captures} captures for you to check first` : 'Has a capture for you to check first';
  if (data.type === 'login' && data.purpose === 'human_check') return 'Needs you to pass a human check on your computer';
  if (data.type === 'login' && data.status === 'needs_code') return 'Needs the code the site asks for';
  if (data.type === 'login') return 'Needs you to sign in on your computer';
  return 'Wants to act for you';
}

/** The card in its Node chat on the web, where it is answered. */
export function nodeCardUrl(card: Pick<NodeCard, 'id' | 'roomId'>, nodeUrl: string | null | undefined): string | null {
  return nodeUrl ? `${nodeUrl.replace(/\/$/, '')}/r/${encodeURIComponent(card.roomId)}#m-${encodeURIComponent(card.id)}` : null;
}
