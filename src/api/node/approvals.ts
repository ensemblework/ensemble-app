import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch, ApiError } from '../client';
import { config } from '../config';
import { decisionKeys } from '../hub/decisions';
import { shellKeys } from '../hub/shell';
import { mockSettle } from './approvals-mock';
import { useLocalAnswers } from './approvals-decide';
import { nodeKeys } from './bootstrap';
import { upsertMessage, type MessagePage } from './messages-cache';
import { waitsOnOwner } from './card-answers';
import { fetchMessage } from './reread-cards';
import { NodeMessageSchema, settledStatus, type NodeMessage } from './messages-schema';

/**
 * Approval cards answered in the Node chat, where they are:
 * `POST /api/node/approvals/:messageId { decision: "approve" | "discard" }`
 * (`apps/hub-api/src/node/routes.ts`, `settleApproval` in `node/approvals.ts`),
 * the same call the web's card buttons make (`useSettle` in ensemble-node).
 * Only the card's owner may answer it, once; the server answers 409 when it
 * was answered first. A card whose work then fails comes back `pending` with
 * `data.error`, and can be answered again.
 *
 * A computer's question and a run's question are answered in the chat too,
 * as their Ensemble decision (`approvals-decide.ts`). Cards that truly need
 * the web keep the link there, and say why (`webReason`): a secret or an
 * administrator password is sealed for the computer in the browser, a
 * sign-in and a human check happen there, captures are looked at first, and
 * a request to someone else's crew can be edited before it is sent.
 */

export type ChatApprovalAnswers = { approve: string; discard: string };

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

/**
 * The two answers of a card the phone can answer in place, in the web's words
 * (`cardWords` in ensemble-node), or null when it is answered on the web or is
 * no longer waiting.
 */
export function chatApprovalAnswers(message: Pick<NodeMessage, 'kind' | 'data'>): ChatApprovalAnswers | null {
  if (message.kind !== 'approval' || message.data.status !== 'pending') return null;
  const data = message.data;
  switch (data.type) {
    case 'tools':
      // The phone says "Allowed" and "Not allowed" for these, as in the crew mockup.
      return { approve: 'Allow', discard: "Don't allow" };
    case 'post':
      // A request to someone else's crew is edited before it is sent: the web.
      return data.request ? null : { approve: 'Post', discard: 'Discard' };
    case 'session':
      if (data.action === 'delete') return { approve: 'Delete session', discard: 'Keep session' };
      if (data.action === 'hand_over') return { approve: 'Hand it over', discard: 'Discard' };
      return { approve: 'Start it', discard: 'Discard' };
    case 'node_proposal':
      return { approve: 'Make it', discard: 'Discard' };
    case 'crew_add':
      return { approve: 'Approve', discard: 'Not now' };
    case 'plan_decision':
      return { approve: text(data.approveLabel) ?? 'Try again', discard: text(data.discardLabel) ?? 'Finish without it' };
    case 'disclosure':
      return data.mode === 'answer' ? { approve: 'Answer', discard: "Don't answer" } : { approve: 'Allow', discard: "Don't share" };
    default:
      return null;
  }
}

/** Why a card waiting for you is answered on Ensemble Node's web, in a line under it. */
export function webReason(data: Record<string, unknown>): string {
  switch (data.type) {
    case 'secret':
      return 'A secret is typed on the web and sealed for your computer.';
    case 'sudo':
      return 'The administrator password is typed on the web and sealed for your computer.';
    case 'login':
      if (data.purpose === 'human_check') return 'The human check opens on the web.';
      if (data.status === 'needs_code') return 'The code the site asks for is typed on the web.';
      return 'You sign in on the web, sealed for your computer.';
    case 'media_preview':
      return 'Look at the captures on the web before they are sent.';
    case 'post':
      return 'You can change the request on the web before it is sent.';
    case 'peer_request':
      return 'Their request is answered on the web.';
    case 'device_code':
      return 'The sign-in code is on the web.';
    case 'live':
      return 'The live session opens on the web.';
    default:
      return 'This one is answered in Ensemble Node on the web.';
  }
}

/** Settle a card on the server (the chat's buttons and Needs me's). */
export function postSettle(messageId: string, decision: 'approve' | 'discard') {
  return apiFetch(`/api/node/approvals/${encodeURIComponent(messageId)}`, { method: 'POST', body: { decision }, schema: SettledSchema }).then((result) => result.message);
}

const SettledSchema = z.object({ message: NodeMessageSchema }).loose();

/**
 * Answer a card in this room. The answered card replaces the old one in the
 * room's messages; what waits for you is read again (the Chats "Needs you"
 * and the Node tab's dot). Answered elsewhere first (409), the room is read
 * again to show how.
 */
/** A two-answer card's answer on its way (`useSettleApproval`). */
export const settleKey = ['settle-card'] as const;

export function useSettleApproval(roomId: string) {
  const client = useQueryClient();
  const key = nodeKeys.messages(roomId);
  return useMutation<NodeMessage, Error, { message: NodeMessage; decision: 'approve' | 'discard' }>({
    // The questions strip keeps a card answered in it while this is on its way (`settleKey`).
    mutationKey: settleKey,
    mutationFn: async ({ message, decision }) => {
      if (config.useMocks) return mockSettle(message, decision);
      return postSettle(message.id, decision);
    },
    // The card reads as answered at once (approved: working on it); the server's copy replaces it.
    onMutate: ({ message, decision }) => useLocalAnswers.getState().set(message.id, { status: decision === 'approve' ? 'applying' : settledStatus(message.data.type, decision), answeredAt: new Date().toISOString() }),
    onSuccess: (message) => {
      client.setQueryData<MessagePage>(key, (page) => upsertMessage(page, message) ?? page);
      // Settled: keep reading it as Ensemble says, also where only the activity feed has the card (not loaded here),
      // until the feed is read again; asking again (an attempt that failed), it shows the card's own state.
      if (waitsOnOwner(message.data)) useLocalAnswers.getState().clear(message.id);
      else useLocalAnswers.getState().set(message.id, { status: typeof message.data.status === 'string' ? message.data.status : 'applied', answeredAt: new Date().toISOString() });
    },
    onError: (error, { message }) => {
      // Answered elsewhere meanwhile: the card is read again and shows that answer, not this phone's guess.
      if (error instanceof ApiError && error.status === 409) {
        void fetchMessage(message.id)
          .then((fresh) => client.setQueryData<MessagePage>(key, (page) => upsertMessage(page, fresh) ?? page))
          .catch(() => client.invalidateQueries({ queryKey: key }))
          .finally(() => useLocalAnswers.getState().clear(message.id));
      } else useLocalAnswers.getState().clear(message.id);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: nodeKeys.activity() });
      // Needs me lists every card now: one answered here leaves it.
      void client.invalidateQueries({ queryKey: decisionKeys.all });
      void client.invalidateQueries({ queryKey: shellKeys.all });
    },
  });
}
