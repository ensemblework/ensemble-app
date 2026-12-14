import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';
import { mockNodeCards } from '@/mocks/needs-me';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';
import { chatApprovalAnswers, postSettle } from '../node/approvals';
import { useLocalAnswers } from '../node/approvals-decide';
import { nodeKeys } from '../node/bootstrap';
import { upsertMessage, type MessagePage } from '../node/messages-cache';
import type { NodeMessage } from '../node/messages-schema';
import { decisionKeys } from './decisions';
import { useMockNeedsMe } from './decisions-mock';
import { shellKeys, type Shell } from './shell';

/**
 * Needs me: the cards a node waits on its owner for, in its Node chat
 * (`GET /api/node/approvals`, `approvalCards` with `hub: true` in
 * `apps/hub-api/src/node/routes.ts`; the same rows `GET /api/shell` counts as
 * `nodeApprovals`). Every owner-only card once it has waited in its chat (a
 * minute while the person is in that chat, at once otherwise), with its node,
 * its room and `url` (the card in the Node chat on the web). A computer's
 * question and a run's question are not here: their decision is listed
 * instead (`decisions.ts`), so nothing shows twice.
 *
 * Cards with two answers (tools, post, session, crew…) are answered in Needs
 * me with `POST /api/node/approvals/:id`, as the chat's buttons do. The rest
 * open the Node chat in the app, at the card.
 */

const NodeCardSchema = z
  .object({
    id: z.string(),
    roomId: z.string(),
    kind: z.string().optional(),
    body: z.string().nullable().optional(),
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
    /** The node that asks (`publicNode`). */
    node: z.object({ id: z.string(), slug: z.string(), name: z.string(), avatar: z.unknown().optional() }).loose().nullable().optional().catch(null),
    room: z.object({ id: z.string(), title: z.string().nullable().optional(), kind: z.string().optional() }).loose().nullable().optional().catch(null),
    /** The card in its Node chat on the web. */
    url: z.string().nullable().optional(),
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

/** Mock mode: the fixture's cards less those answered this session (in Needs me or in a chat). */
export function mockNodeCardsNow(answered: readonly string[] = useMockNeedsMe.getState().answered): NodeCards {
  return { ...mockNodeCards, approvals: mockNodeCards.approvals.filter((card) => !answered.includes(card.id)) };
}

/** The list as a query, also for reading it once (a Node chat reads `nodeUrl` to open a card on the web). */
export const nodeCardsQuery = () =>
  queryOptions({
    queryKey: nodeCardKeys.all,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockNodeCardsNow()) : fetchNodeCards(signal)),
  });

export function useNodeCards() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  return useQuery({
    ...nodeCardsQuery(),
    enabled: config.useMocks || signedIn,
    refetchInterval: config.useMocks ? false : 30_000,
    // Opening Needs me always reads the cards again: an ask is listed there the moment it is asked.
    staleTime: config.useMocks ? Infinity : 0,
  });
}

/** The two answers Needs me offers for a card, in the chat's words, or null when it opens the chat. */
export function nodeCardAnswers(card: NodeCard) {
  return chatApprovalAnswers({ kind: card.kind ?? 'approval', data: { ...(card.data ?? {}), status: card.data?.status ?? 'pending' } });
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const handle = (value: unknown, fallback: string) => (text(value) ? `@${text(value).replace(/^@/, '')}` : fallback);

/** What the card asks for, after the node's name (Ensemble Node's `cardWords(...).wants`, as a sentence). */
export function nodeCardAsk(card: NodeCard): string {
  const data = (card.data ?? {}) as Record<string, unknown>;
  const room = text(card.room?.title) || 'the chat';
  const captures = Array.isArray(data.evidence) ? data.evidence.length : 0;
  switch (data.type) {
    case 'media_preview':
      return captures > 1 ? `Has ${captures} captures for you to check first` : 'Has a capture for you to check first';
    case 'login':
      if (data.purpose === 'human_check') return 'Needs you to pass a human check on your computer';
      if (data.status === 'needs_code') return 'Needs the code the site asks for';
      return 'Needs you to sign in on your computer';
    case 'tools':
      return 'Wants to use its tools for you';
    case 'post': {
      const request = data.request as { to?: { handle?: unknown; name?: unknown } } | undefined;
      if (request) return `Drafted a request to ${handle(request.to?.handle, text(request.to?.name) || 'someone')} for you to send`;
      if (data.result) return `Drafted a result to post in ${room}`;
      return data.disclosure || data.peerRequest ? `Drafted an answer to post in ${room}` : `Wants to post in ${room} for you`;
    }
    case 'session':
      if (data.action === 'delete') return 'Wants to delete an agent session';
      if (data.action === 'hand_over') return `Wants to hand a session to ${handle((data.input as { to?: unknown } | undefined)?.to, 'another node')}`;
      return 'Wants to start work on your computer';
    case 'node_proposal':
      return data.action === 'crew' ? 'Proposes a crew' : 'Proposes a new node';
    case 'crew_add':
      return `Wants to add ${handle(data.nodeSlug, text(data.nodeName) || 'another node')} to ${text(data.crewTitle) || 'the crew'}`;
    case 'plan_decision':
      return 'Needs your decision on its plan';
    case 'disclosure': {
      const asker = text((data.asker as { name?: unknown } | undefined)?.name) || 'someone';
      return data.mode === 'answer' ? `Asks before answering ${asker}` : `Asks before sharing with ${asker}`;
    }
    case 'secret':
      return `Needs a secret: ${text(data.name) || 'a value'}`;
    case 'sudo':
      return 'Wants to run a command as administrator';
    case 'peer_request': {
      const from = text((data.from as { name?: unknown } | undefined)?.name) || 'Someone';
      return `Brings you ${from}'s request for ${data.kind === 'review' ? 'a review' : 'work'}`;
    }
    case 'device_code':
      return 'Has a sign-in code for you';
    case 'live':
      return 'Shares a live session with you';
    default:
      return 'Wants to act for you';
  }
}

/** The card in its Node chat on the web. */
export function nodeCardUrl(card: Pick<NodeCard, 'id' | 'roomId'>, nodeUrl: string | null | undefined): string | null {
  return nodeUrl ? `${nodeUrl.replace(/\/$/, '')}/r/${encodeURIComponent(card.roomId)}#m-${encodeURIComponent(card.id)}` : null;
}

type SettleContext = { before: NodeCards | undefined; counted: boolean };

/**
 * Answer a card from Needs me, as the chat's buttons do. It leaves the list
 * and the count at once, and its chat shows the answer at once
 * (`useLocalAnswers`); a failure brings it back. Answered first elsewhere
 * (409): it stays gone. The room, what waits in Node and the count are read
 * again once it settles.
 */
export function useSettleNodeCard() {
  const client = useQueryClient();
  return useMutation<NodeMessage | null, Error, { card: NodeCard; decision: 'approve' | 'discard' }, SettleContext>({
    mutationFn: ({ card, decision }) => {
      if (config.useMocks) {
        useMockNeedsMe.getState().answer(card.id);
        return Promise.resolve(null);
      }
      return postSettle(card.id, decision);
    },
    onMutate: async ({ card, decision }) => {
      await client.cancelQueries({ queryKey: nodeCardKeys.all });
      const before = client.getQueryData<NodeCards>(nodeCardKeys.all);
      client.setQueryData<NodeCards>(nodeCardKeys.all, (cards) => (cards ? { ...cards, approvals: cards.approvals.filter((row) => row.id !== card.id) } : cards));
      const counted = Boolean(before?.approvals.some((row) => row.id === card.id));
      if (counted) client.setQueryData<Shell>(shellKeys.all, (shell) => (shell ? { ...shell, needsMe: Math.max(0, shell.needsMe - 1) } : shell));
      useLocalAnswers.getState().set(card.id, { status: decision === 'approve' ? 'applying' : 'discarded', answeredAt: new Date().toISOString() });
      return { before, counted };
    },
    onError: (error, { card }, context) => {
      if (error instanceof ApiError && error.status === 409) return;
      useLocalAnswers.getState().clear(card.id);
      if (context?.before) client.setQueryData(nodeCardKeys.all, context.before);
      if (context?.counted) client.setQueryData<Shell>(shellKeys.all, (shell) => (shell ? { ...shell, needsMe: shell.needsMe + 1 } : shell));
    },
    onSuccess: (message, { card }) => {
      // The answered card replaces the old one in its chat (mock mode keeps the answer given here).
      if (!message) return;
      client.setQueryData<MessagePage>(nodeKeys.messages(card.roomId), (page) => upsertMessage(page, message) ?? page);
      useLocalAnswers.getState().clear(card.id);
    },
    onSettled: (_result, _error, { card }) => {
      void client.invalidateQueries({ queryKey: nodeKeys.messages(card.roomId) });
      void client.invalidateQueries({ queryKey: nodeKeys.activity() });
      void client.invalidateQueries({ queryKey: decisionKeys.all });
      void client.invalidateQueries({ queryKey: shellKeys.all });
    },
  });
}
