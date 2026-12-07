import { mockActivity } from '@/mocks/node';

import { useMockNeedsMe } from '../hub/decisions-mock';
import type { NodeActivity } from './bootstrap';
import { settledStatus, type NodeMessage } from './messages-schema';

/**
 * Mock mode only: approval cards answered in a Node chat this session. The
 * card's message changes in the room's cache; here it leaves what waits for
 * you (`GET /api/node/activity`), so the Chats "Needs you" and the Node tab's
 * dot go with it. Nothing is saved.
 */
const answered = new Set<string>();

/** The card as the server returns it once answered (`settleApproval`). */
export function mockSettle(message: NodeMessage, decision: 'approve' | 'discard'): NodeMessage {
  answered.add(message.id);
  // Needs me's mock lists the same cards: it leaves there too.
  useMockNeedsMe.getState().answer(message.id);
  return { ...message, data: { ...message.data, status: settledStatus(message.data.type ?? 'tools', decision), error: null } };
}

/** `GET /api/node/activity` without the cards answered here, in Needs me, or by their decision. */
export function mockActivityNow(elsewhere: readonly string[] = useMockNeedsMe.getState().answered): NodeActivity {
  const done = (card: NodeActivity['approvals'][number]) => {
    const decisionId = (card.data as { decisionId?: unknown } | undefined)?.decisionId;
    return answered.has(card.id) || elsewhere.includes(card.id) || (typeof decisionId === 'string' && elsewhere.includes(decisionId));
  };
  return { ...mockActivity, approvals: mockActivity.approvals.filter((card) => !done(card)) };
}

/**
 * Cards whose decision Needs me answered this session (`useMockNeedsMe`), as the
 * server would update them: a computer's question allowed, a run's question answered.
 */
export function withMockAnswers(messages: NodeMessage[], answered: readonly string[] = useMockNeedsMe.getState().answered): NodeMessage[] {
  if (!answered.length) return messages;
  let changed = false;
  const next = messages.map((row) => {
    const decisionId = typeof row.data.decisionId === 'string' ? row.data.decisionId : null;
    if (row.kind !== 'approval' || row.data.status !== 'pending' || !decisionId || !answered.includes(decisionId)) return row;
    changed = true;
    const answer = row.data.type === 'run_decision' ? { status: 'answered', decision: 'allow', answeredBy: 'elsewhere' } : { status: 'allowed', answer: null };
    return { ...row, data: { ...row.data, ...answer } };
  });
  return changed ? next : messages;
}
