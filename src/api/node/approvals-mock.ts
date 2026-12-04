import { mockActivity } from '@/mocks/node';

import type { NodeActivity } from './bootstrap';
import type { NodeMessage } from './messages-schema';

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
  const type = typeof message.data.type === 'string' ? message.data.type : 'tools';
  const done = type === 'post' ? 'posted' : type === 'plan_decision' || type === 'crew_add' || type === 'disclosure' ? 'approved' : 'applied';
  return { ...message, data: { ...message.data, status: decision === 'approve' ? done : type === 'disclosure' ? 'declined' : 'discarded', error: null } };
}

/** `GET /api/node/activity` without the cards answered here. */
export function mockActivityNow(): NodeActivity {
  return { ...mockActivity, approvals: mockActivity.approvals.filter((card) => !answered.has(card.id)) };
}
