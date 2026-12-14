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

/** A run that waits on my answer with no question card here: its question is answered in Needs me. */
export type WaitingRun = { jobId: string; title: string | null };

/**
 * What the strip lists for one chat: the questions loaded here and, from the activity feed, those not loaded (older
 * than the pages read); runs that wait on me with no question card; and loaded cards the feed no longer lists (answered
 * elsewhere, their update missed), to read again.
 */
export function stripEntries(input: { loaded: readonly ChatMessage[]; activity: NodeActivity | undefined; roomId: string; meId: string; local: Readonly<Record<string, LocalAnswer>> }): { cards: ChatMessage[]; runs: WaitingRun[]; stale: string[] } {
  const here = new Set(input.loaded.map((row) => row.id));
  const extra: ChatMessage[] = [];
  for (const row of input.activity?.approvals ?? []) {
    if (row.roomId !== input.roomId || here.has(row.id)) continue;
    const parsed = NodeMessageSchema.safeParse(row);
    if (parsed.success && waitingCard(parsed.data, input.meId, input.local)) extra.push(parsed.data);
  }
  const cards = [...input.loaded, ...extra].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const asked = new Set(cards.map((row) => (typeof row.data.jobId === 'string' ? row.data.jobId : null)).filter(Boolean));
  const runs: WaitingRun[] = [];
  for (const run of input.activity?.runs ?? []) {
    if (run.roomId !== input.roomId || run.status !== 'waiting_approval' || !run.jobId || asked.has(run.jobId)) continue;
    const title = (run as { title?: unknown }).title;
    runs.push({ jobId: run.jobId, title: typeof title === 'string' ? title : null });
  }
  const listed = new Set((input.activity?.approvals ?? []).map((row) => row.id));
  const full = (input.activity?.approvals.length ?? ACTIVITY_CARDS) >= ACTIVITY_CARDS;
  const stale = input.activity && !full ? input.loaded.filter((row) => !listed.has(row.id)).map((row) => row.id) : [];
  return { cards, runs, stale };
}

/** One line naming a question: its first line, else its title. */
export function askLine(message: ChatMessage): string {
  const title = typeof message.data.title === 'string' ? message.data.title.trim() : '';
  const first = messagePreview(message);
  return first && title && !first.includes(title) ? `${first} · ${title}` : first || title || 'A question for you';
}
