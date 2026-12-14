import type { Decision } from '@/api/hub/decisions';
import type { NodeActivity } from '@/api/node/bootstrap';
import { waitsOnOwner, withLocalAnswer, type LocalAnswer } from '@/api/node/card-answers';
import { messagePreview, NodeMessageSchema, type ChatMessage } from '@/api/node/messages-schema';

import { cardsIn, type TimelineItem } from './timeline';

/** The most cards the activity feed lists (hub-api node/routes.ts `pendingApprovals`): a card missing from a full list may only be older. */
const ACTIVITY_CARDS = 50;

/** My own card that still waits on me, counting what I answered here as answered. */
const waitingCard = (message: ChatMessage, meId: string, local: Readonly<Record<string, LocalAnswer>>) =>
  message.kind === 'approval' && message.authorAccountId === meId && !message.local && waitsOnOwner(withLocalAnswer(message.data, local[message.id]));

/**
 * The questions in this chat that still wait for me, oldest first: my own cards (only their owner answers them)
 * that Ensemble's Needs me counts (`waitsOnOwner`), with what I answered here counted as answered.
 */
export function waitingAsks(items: readonly TimelineItem[], meId: string, local: Readonly<Record<string, LocalAnswer>>): ChatMessage[] {
  return [...cardsIn(items).values()].filter((message) => waitingCard(message, meId, local)).sort((a, b) => a.seq - b.seq);
}

/**
 * What the strip lists for one chat, as Ensemble's Needs me does: the questions loaded here and, from the activity feed,
 * those not loaded (a copy loaded here, `loadedCards`, settled or not, is the truth over the feed); a run's question that
 * Needs me lists (`decisions`, pending) with no card here and not held for a plan's lead; and loaded cards the feed no
 * longer lists (answered elsewhere, their update missed), to read again.
 */
export function stripEntries(input: {
  loaded: readonly ChatMessage[];
  /** Every message loaded in this chat, waiting or not. */
  loadedCards: readonly ChatMessage[];
  activity: NodeActivity | undefined;
  decisions: readonly Decision[] | undefined;
  roomId: string;
  meId: string;
  local: Readonly<Record<string, LocalAnswer>>;
  now?: number;
}): { cards: ChatMessage[]; decisions: Decision[]; stale: string[] } {
  const loadedIds = new Set(input.loadedCards.map((row) => row.id));
  const extra: ChatMessage[] = [];
  for (const row of input.activity?.approvals ?? []) {
    if (row.roomId !== input.roomId || loadedIds.has(row.id)) continue;
    const parsed = NodeMessageSchema.safeParse(row);
    if (parsed.success && waitingCard(parsed.data, input.meId, input.local)) extra.push(parsed.data);
  }
  const cards = [...input.loaded, ...extra].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  // A decision with any card here, answered or not, is that card's: never an entry of its own.
  const carded = new Set([...input.loadedCards, ...input.loaded, ...(input.activity?.approvals ?? [])].map((row) => decisionOf(row.data)).filter(Boolean));
  const jobsHere = new Set((input.activity?.runs ?? []).filter((run) => run.roomId === input.roomId && run.jobId).map((run) => run.jobId));
  const now = input.now ?? Date.now();
  const decisions = (input.decisions ?? []).filter((row) => {
    const detail = (row.detail ?? {}) as Record<string, unknown>;
    const jobId = typeof detail.jobId === 'string' ? detail.jobId : (row.sessionId ?? '');
    return row.status === 'pending' && row.canAnswer !== false && !detail.heldForLead && jobsHere.has(jobId) && !carded.has(row.id) && !(Date.parse(row.expiresAt) <= now);
  });
  const listed = new Set((input.activity?.approvals ?? []).map((row) => row.id));
  const full = (input.activity?.approvals.length ?? ACTIVITY_CARDS) >= ACTIVITY_CARDS;
  const stale = input.activity && !full ? input.loaded.filter((row) => !listed.has(row.id)).map((row) => row.id) : [];
  return { cards, decisions, stale };
}

const decisionOf = (data: unknown): string | null => {
  const id = (data as { decisionId?: unknown } | undefined)?.decisionId;
  return typeof id === 'string' ? id : null;
};

/** One line naming a question: its first line, else its title. */
export function askLine(message: ChatMessage): string {
  const title = typeof message.data.title === 'string' ? message.data.title.trim() : '';
  const first = messagePreview(message);
  return first && title && !first.includes(title) ? `${first} · ${title}` : first || title || 'A question for you';
}
