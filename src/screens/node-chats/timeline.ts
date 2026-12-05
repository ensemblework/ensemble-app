import type { NodeLiveMessage } from '@/api/node/frames';
import { approvalState, isDeleted, messageTools, type ChatMessage, type MessageTool } from '@/api/node/messages-schema';

/**
 * A conversation laid out as list items: day pills, your bubbles, node
 * replies (name and time on the first of a run, the face on the last, the
 * tools they used), approval cards, system lines, and replies still being
 * written. Pure, tested in `chat-list.test.ts`.
 */
export type NodeInfo = { id: string; name: string; handle: string; face: { shape?: string; color?: string; eyes?: string } };

export type TimelineItem =
  | { type: 'day'; key: string; label: string }
  | { type: 'own'; key: string; message: ChatMessage; showTime: boolean }
  | { type: 'node'; key: string; message: ChatMessage; node: NodeInfo | null; showHeader: boolean; tail: boolean; tools: MessageTool[]; cards: ApprovalCardItem[] }
  | { type: 'approval'; key: string; message: ChatMessage; node: NodeInfo | null; state: 'pending' | 'allowed' | 'denied' }
  | { type: 'system'; key: string; message: ChatMessage }
  | { type: 'draft'; key: string; draft: NodeLiveMessage; node: NodeInfo | null };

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

/** Whether a message is drawn in the timeline at all. Cards inside a plan card are not. */
export function shownInTimeline(message: ChatMessage): boolean {
  if (message.planId) return false;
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
  return [...items, ...draftItems(drafts, nodes)];
}

/** Replies still being written, after the messages. Kept apart so a new word re-renders only its own row. */
export function draftItems(drafts: readonly NodeLiveMessage[], nodes: ReadonlyMap<string, NodeInfo>): TimelineItem[] {
  return drafts.flatMap((draft) => (!draft.text && !draft.tools.length && draft.endedAt !== undefined ? [] : [{ type: 'draft' as const, key: draft.id, draft, node: nodes.get(draft.nodeId) ?? null }]));
}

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
