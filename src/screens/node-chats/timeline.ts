import type { NodeLiveMessage, NodeLiveStatus } from '@/api/node/frames';
import { approvalState, isDeleted, messageTools, type ChatMessage, type MessageTool } from '@/api/node/messages-schema';

/**
 * A conversation laid out as list items: day pills, your bubbles, node
 * replies (name and time on the first of a run, the face on the last, the
 * tools they used), approval cards, system lines, replies still being
 * written, and what each node is doing (working, or waiting for your answer).
 * Pure, tested in `chat-list.test.ts`.
 */
export type NodeInfo = { id: string; name: string; handle: string; face: { shape?: string; color?: string; eyes?: string } };

export type TimelineItem =
  | { type: 'day'; key: string; label: string }
  | { type: 'own'; key: string; message: ChatMessage; showTime: boolean }
  | { type: 'node'; key: string; message: ChatMessage; node: NodeInfo | null; showHeader: boolean; tail: boolean; tools: MessageTool[]; cards: ApprovalCardItem[] }
  | { type: 'approval'; key: string; message: ChatMessage; node: NodeInfo | null; state: 'pending' | 'allowed' | 'denied' }
  | { type: 'system'; key: string; message: ChatMessage }
  | { type: 'draft'; key: string; draft: NodeLiveMessage; node: NodeInfo | null; waiting: boolean }
  /** A node is working and has not written yet. */
  | { type: 'working'; key: string; nodeId: string; node: NodeInfo | null }
  /** A node waits for your answer on a card (`cardId`), then goes on. */
  | { type: 'waiting'; key: string; nodeId: string; node: NodeInfo | null; cardId: string | null };

/** An approval card drawn inside the reply that follows it, as in the crew mockup. */
export type ApprovalCardItem = { message: ChatMessage; state: 'pending' | 'allowed' | 'denied' };

/** Messages from the same author this close together read as one run. */
const RUN_MS = 5 * 60_000;

const dayKey = (iso: string) => {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

/** "Monday 30 November", as on the day pills. */
export function dayLabel(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) }).replace(',', '');
}

/** "3:49 PM", as under the bubbles. */
export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

const author = (message: ChatMessage) => (message.authorKind === 'node' ? `node:${message.authorNodeId}` : message.authorKind === 'human' ? `human:${message.authorAccountId}` : 'system');

/**
 * Whether a message is drawn in the timeline at all. A plan's run cards are not (the app has no plan card), but a
 * plan step's question to its owner is: an ask always shows in its chat until it is answered.
 */
export function shownInTimeline(message: ChatMessage): boolean {
  if (message.planId && message.kind !== 'approval') return false;
  if (message.kind === 'text' || message.kind === 'approval' || message.kind === 'status' || message.kind === 'error') return true;
  // Runs, plans and other cards show as a line when they say something.
  return message.body.trim().length > 0;
}

export function buildTimeline(
  messages: readonly ChatMessage[],
  drafts: readonly NodeLiveMessage[],
  nodes: ReadonlyMap<string, NodeInfo>,
  meId: string,
  now = new Date(),
): TimelineItem[] {
  const all = messages.filter(shownInTimeline);
  const close = (a: ChatMessage, b: ChatMessage) => dayKey(a.createdAt) === dayKey(b.createdAt) && Math.abs(Date.parse(a.createdAt) - Date.parse(b.createdAt)) < RUN_MS;

  // Approval cards a node posts just before its reply go inside that reply, as in the crew mockup.
  const cardsOf = new Map<string, ApprovalCardItem[]>();
  const inside = new Set<string>();
  for (let index = 0; index < all.length; index += 1) {
    if (all[index]!.kind !== 'approval') continue;
    let end = index;
    while (all[end + 1]?.kind === 'approval' && all[end + 1]!.authorNodeId === all[index]!.authorNodeId) end += 1;
    const reply = all[end + 1];
    if (reply && reply.kind === 'text' && reply.authorNodeId && reply.authorNodeId === all[index]!.authorNodeId && close(all[end]!, reply)) {
      const cards = all.slice(index, end + 1);
      cardsOf.set(reply.id, cards.map((card) => ({ message: card, state: approvalState(card) ?? 'pending' })));
      for (const card of cards) inside.add(card.id);
    }
    index = end;
  }
  const shown = all.filter((message) => !inside.has(message.id));

  const items: TimelineItem[] = [];
  let lastDay = '';
  shown.forEach((message, index) => {
    const day = dayKey(message.createdAt);
    if (day !== lastDay) {
      items.push({ type: 'day', key: `day-${day}`, label: dayLabel(message.createdAt, now) });
      lastDay = day;
    }
    const previous = shown[index - 1];
    const next = shown[index + 1];
    const run = (other: ChatMessage | undefined) => Boolean(other) && other!.kind === 'text' && author(other!) === author(message) && close(other!, message);
    const node = message.authorNodeId ? (nodes.get(message.authorNodeId) ?? null) : null;
    const key = message.clientId ? `c-${message.clientId}` : message.id;

    if (message.kind === 'approval') {
      items.push({ type: 'approval', key, message, node, state: approvalState(message) ?? 'pending' });
      return;
    }
    if (message.authorKind === 'system' || message.kind !== 'text') {
      items.push({ type: 'system', key, message });
      return;
    }
    if (message.authorKind === 'human' && message.authorAccountId === meId) {
      items.push({ type: 'own', key, message, showTime: !run(next) || Boolean(message.failed) });
      return;
    }
    items.push({ type: 'node', key, message, node, showHeader: !run(previous), tail: !run(next), tools: isDeleted(message) ? [] : messageTools(message), cards: cardsOf.get(message.id) ?? [] });
  });
  return [...items, ...liveItems(drafts, [], nodes)];
}

/**
 * Replies still being written, then what each node is doing, after the
 * messages. Kept apart so a new word re-renders only its own row.
 *
 * - A node thinking shows a working row at once, until its first words or
 *   tool arrive (its draft takes over), its reply lands or it goes idle.
 * - A node waiting on a card shows "Waiting for your answer". Once the card
 *   is answered (here, or anywhere: `cardOpen` says false) it is working
 *   again, before the server says so.
 */
export function liveItems(
  drafts: readonly NodeLiveMessage[],
  statuses: readonly NodeLiveStatus[],
  nodes: ReadonlyMap<string, NodeInfo>,
  cardOpen: (cardId: string) => boolean = () => true,
): TimelineItem[] {
  const waiting = new Set(statuses.filter((row) => row.state === 'waiting' && (!row.cardId || cardOpen(row.cardId))).map((row) => row.nodeId));
  const items: TimelineItem[] = drafts.flatMap((draft) =>
    // Nothing written yet: an ended draft has nothing to show, and a waiting node's row says it all.
    !draft.text && !draft.tools.length && (draft.endedAt !== undefined || waiting.has(draft.nodeId))
      ? []
      : [{ type: 'draft' as const, key: draft.id, draft, node: nodes.get(draft.nodeId) ?? null, waiting: waiting.has(draft.nodeId) }],
  );
  for (const status of statuses) {
    const node = nodes.get(status.nodeId) ?? null;
    if (waiting.has(status.nodeId)) {
      items.push({ type: 'waiting', key: `waiting:${status.nodeId}`, nodeId: status.nodeId, node, cardId: status.cardId });
      continue;
    }
    // Writing already: its draft is the working row.
    if (drafts.some((draft) => draft.nodeId === status.nodeId && draft.endedAt === undefined)) continue;
    items.push({ type: 'working', key: `working:${status.nodeId}`, nodeId: status.nodeId, node });
  }
  return items;
}

/** The approval cards laid out in a conversation, by id, wherever they are drawn (on their own or inside a reply). */
export function cardsIn(items: readonly TimelineItem[]): Map<string, ChatMessage> {
  const cards = new Map<string, ChatMessage>();
  for (const item of items) {
    if (item.type === 'approval') cards.set(item.message.id, item.message);
    else if (item.type === 'node') for (const card of item.cards) cards.set(card.message.id, card.message);
  }
  return cards;
}

/** Replies still being written, after the messages (no statuses). */
export function draftItems(drafts: readonly NodeLiveMessage[], nodes: ReadonlyMap<string, NodeInfo>): TimelineItem[] {
  return liveItems(drafts, [], nodes);
}

/** "Thinking it through": what a node working on your request shows before its first words, in turn (Ensemble Node's `WorkingStatus`). */
export const WORKING_PHRASES = ['Thinking it through', 'Connecting the dots', 'Working on it', 'Putting it together'] as const;

/** How long each working phrase shows. */
export const WORKING_PHRASE_MS = 5200;

/** "Used 16 tools" and the distinct tool names after it: "Deep research, Search papers, Save file". */
export function toolsSummary(tools: readonly Pick<MessageTool, 'name' | 'state'>[]): { count: number; names: string; failed: number } {
  const names: string[] = [];
  for (const tool of tools) if (!names.includes(tool.name)) names.push(tool.name);
  const failed = tools.filter((tool) => tool.state === 'failed' || tool.state === 'error').length;
  return { count: tools.length, names: names.join(', '), failed };
}

/** Whether a reply's text holds links (Markdown links, web addresses, issue numbers): buttons VoiceOver must reach. */
export function hasLinks(body: string): boolean {
  return /\]\(|https?:\/\/|(^|\s)#\d+/.test(body);
}
