import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch, ApiError } from '../client';
import { config } from '../config';
import { mockSettle } from './approvals-mock';
import { nodeKeys } from './bootstrap';
import { upsertMessage, type MessagePage } from './messages-cache';
import { NodeMessageSchema, type NodeMessage } from './messages-schema';

/**
 * Approval cards answered in the Node chat, where they are:
 * `POST /api/node/approvals/:messageId { decision: "approve" | "discard" }`
 * (`apps/hub-api/src/node/routes.ts`, `settleApproval` in `node/approvals.ts`),
 * the same call the web's card buttons make (`useSettle` in ensemble-node).
 * Only the card's owner may answer it, once; the server answers 409 when it
 * was answered first. A card whose work then fails comes back `pending` with
 * `data.error`, and can be answered again.
 *
 * Cards that need the web keep the link there: a secret is sealed for the
 * computer in the browser, a sign-in and a human check use the card's own
 * buttons, a computer or administrator request and a run's question are
 * answered as their Ensemble decision, captures are looked at first, and a
 * request between people's crews can be edited before it is sent.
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

const SettledSchema = z.object({ message: NodeMessageSchema }).loose();

/**
 * Answer a card in this room. The answered card replaces the old one in the
 * room's messages; what waits for you is read again (the Chats "Needs you"
 * and the Node tab's dot). Answered elsewhere first (409), the room is read
 * again to show how.
 */
export function useSettleApproval(roomId: string) {
  const client = useQueryClient();
  const key = nodeKeys.messages(roomId);
  return useMutation<NodeMessage, Error, { message: NodeMessage; decision: 'approve' | 'discard' }>({
    mutationFn: async ({ message, decision }) => {
      if (config.useMocks) return mockSettle(message, decision);
      const result = await apiFetch(`/api/node/approvals/${encodeURIComponent(message.id)}`, { method: 'POST', body: { decision }, schema: SettledSchema });
      return result.message;
    },
    onSuccess: (message) => client.setQueryData<MessagePage>(key, (page) => upsertMessage(page, message) ?? page),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) void client.invalidateQueries({ queryKey: key });
    },
    onSettled: () => client.invalidateQueries({ queryKey: nodeKeys.activity() }),
  });
}
