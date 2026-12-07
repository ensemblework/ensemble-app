import { create } from 'zustand';

import { mockApplyQueue, mockDecisions, mockNodeCards, mockWaitingTasks } from '@/mocks/needs-me';

import type { ApplyItem } from './decisions-apply-view';
import type { Decision } from './decisions';

/**
 * Mock mode only: Needs me's fixtures as a small store. Allow, Deny, Reply and
 * Apply take an item out here (`answer`), the lists read what is left, and so
 * does the mock `GET /api/shell`: the Agents badge and Today's banner drop with
 * the lists. Nothing is saved; a new launch starts from the fixtures.
 */
type MockNeedsMe = {
  answered: readonly string[];
  answer: (id: string) => void;
  reset: () => void;
};

export const useMockNeedsMe = create<MockNeedsMe>()((set) => ({
  answered: [],
  answer: (id) => set((state) => (state.answered.includes(id) ? state : { answered: [...state.answered, id] })),
  reset: () => set({ answered: [] }),
}));

const answeredNow = () => useMockNeedsMe.getState().answered;

/** `GET /api/decisions?surface=hub`: the requests not answered yet. */
export function mockPendingDecisions(answered: readonly string[] = answeredNow()): Decision[] {
  return mockDecisions.filter((row) => !answered.includes(row.id));
}

/** A routine conversation's changes held for Apply, until they are applied. */
export function mockHeldItem(conversationId: string, answered: readonly string[] = answeredNow()): ApplyItem | null {
  return mockApplyQueue.find((item) => item.conversationId === conversationId && !answered.includes(item.id)) ?? null;
}

/**
 * The mock `needsMe`: requests you can answer, Node cards and blocked tasks, as
 * the server counts them, and the routine changes waiting for Apply (not applied
 * or hidden on this phone). The server leaves Apply out of its count; the mock
 * keeps it, as the mockups' "3 waiting on you · Allow, reply or apply" does.
 */
export function mockNeedsMeCount(answered: readonly string[], hidden: readonly string[]): number {
  const decisions = mockPendingDecisions(answered).filter((row) => row.canAnswer).length;
  const apply = mockApplyQueue.filter((item) => !answered.includes(item.id) && !hidden.includes(item.id)).length;
  const nodeCards = mockNodeCards.approvals.filter((card) => !answered.includes(card.id)).length;
  return decisions + apply + nodeCards + mockWaitingTasks.length;
}
