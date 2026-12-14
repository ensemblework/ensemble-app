import type { NodeRoom } from '@/api/node/bootstrap';
import type { NodeLiveMessage, NodeLiveStatus } from '@/api/node/frames';
import { approvalState, isDeleted, messageTools, type ChatMessage, type MessageTool } from '@/api/node/messages-schema';
import { describeTool } from '@/components/trace-model';

/**
 * A conversation laid out as list items: day pills, your bubbles, node
 * replies (a run of them joined, the steps they took folded above each),
 * approval cards, the files a turn changed, a turn that failed, system lines,
 * replies still being written, and one activity line per node at work
 * (working, or waiting for your answer). DESIGN_SPEC §4.
 * Pure, tested in `chat-list.test.ts` and `live-rows.test.ts`.
 */
export type NodeInfo = { id: string; name: string; handle: string; face: { shape?: string; color?: string; eyes?: string } };

export type TimelineItem =
  | { type: 'day'; key: string; label: string }
  /** `showTime`: the last of a run (the time under it). `joined`: the next bubble is mine too (its corner tightens). */
  | { type: 'own'; key: string; message: ChatMessage; showTime: boolean; joined?: boolean }
  /**
   * `showHeader`: the first of a run (in a crew, the name line). `tail`: the last of a run (the time under it).
   * `wide`: a table, a code block or headings, so the bubble takes the whole width.
   */
  | { type: 'node'; key: string; message: ChatMessage; node: NodeInfo | null; showHeader: boolean; tail: boolean; tools: MessageTool[]; cards: ApprovalCardItem[]; wide?: boolean }
  | { type: 'approval'; key: string; message: ChatMessage; node: NodeInfo | null; state: 'pending' | 'allowed' | 'denied' }
  | { type: 'system'; key: string; message: ChatMessage }
  /** The files a node's turn edited, created or deleted on your computer (`kind: files`). */
  | { type: 'files'; key: string; message: ChatMessage; node: NodeInfo | null }
  /** A node's turn failed (`kind: error`); `retry`: my message that turn answered, sent again by Retry (`failedTurnRoot`). */
  | { type: 'failed'; key: string; message: ChatMessage; node: NodeInfo | null; retry: ChatMessage | null }
  | { type: 'draft'; key: string; draft: NodeLiveMessage; node: NodeInfo | null; waiting: boolean }
  /**
   * What a node at work is doing, under the last message: its face and one line ("Thinking…", "Reading
   * auth.ts…"), or amber "Waiting for your answer" while it waits on a card (`cardId`). `since`: when this
   * stretch of work began. One per node; the same key from Send to its first words.
   */
  | { type: 'activity'; key: string; nodeId: string; node: NodeInfo | null; text: string; since: number | null; waiting: boolean; cardId: string | null; reconnecting?: boolean };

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
  // The files a turn changed: a card, when it names any.
  if (message.kind === 'files') return Array.isArray(message.data.sources) && message.data.sources.length > 0;
  // Runs, plans and other cards show as a line when they say something.
  return message.body.trim().length > 0;
}

export function buildTimeline(
  messages: readonly ChatMessage[],
  drafts: readonly NodeLiveMessage[],
  nodes: ReadonlyMap<string, NodeInfo>,
  meId: string,
  now = new Date(),
  /** Which node a message of mine wakes (`replyExpectedFrom`): Retry after a failure only for that node's turn. */
  expectFrom?: (body: string) => string | null,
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
    if (message.kind === 'files' && message.authorNodeId) {
      items.push({ type: 'files', key, message, node });
      return;
    }
    if (message.kind === 'error' && message.authorNodeId) {
      // A warning after a turn that went through (files it could not track) is a quiet line, not a failure.
      if (message.data.type === 'file_tracking') items.push({ type: 'system', key, message });
      else items.push({ type: 'failed', key, message, node, retry: failedTurnRoot(shown, index, meId, expectFrom) });
      return;
    }
    if (message.authorKind === 'system' || message.kind !== 'text') {
      items.push({ type: 'system', key, message });
      return;
    }
    if (message.authorKind === 'human' && message.authorAccountId === meId) {
      const joined = run(next) && !message.failed;
      items.push({ type: 'own', key, message, showTime: !joined, joined });
      return;
    }
    const tools = isDeleted(message) ? [] : messageTools(message);
    items.push({ type: 'node', key, message, node, showHeader: !run(previous), tail: !run(next), tools, cards: cardsOf.get(message.id) ?? [], wide: isWide(message.body) });
  });
  return [...items, ...liveItems(drafts, [], nodes)];
}

/** Within this time of my message, a failure right after it is its turn's. */
const ANSWERED_WITHIN_MS = 30 * 60_000;

const mineToSend = (message: ChatMessage | undefined, meId: string): message is ChatMessage =>
  Boolean(message) && message!.authorKind === 'human' && message!.authorAccountId === meId && message!.kind === 'text' && !message!.local && !isDeleted(message!);

/**
 * The message of mine a failed turn was answering, which Retry sends again; null when it is not sure (the turn
 * was a routine's, a plan step's, another node's, or the computer was offline). The failure names it
 * (`rootMessageId`: only the newest failure naming it), or it is the newest thing here, straight after my message
 * within half an hour, from the node that message woke (`expectFrom`). Once I write again after it, there is no
 * Retry: a resend (or anything else I said) has taken its place.
 */
export function failedTurnRoot(shown: readonly ChatMessage[], index: number, meId: string, expectFrom?: (body: string) => string | null): ChatMessage | null {
  const failure = shown[index]!;
  if (failure.data.type === 'computer_offline' || failure.planId) return null;
  const later = shown.slice(index + 1);
  if (later.some((message) => message.authorKind === 'human' && message.authorAccountId === meId)) return null;
  const rootId = (failure as { rootMessageId?: unknown }).rootMessageId;
  if (typeof rootId === 'string' && rootId) {
    if (later.some((message) => message.kind === 'error' && (message as { rootMessageId?: unknown }).rootMessageId === rootId)) return null;
    const root = shown.find((message) => message.id === rootId);
    return mineToSend(root, meId) ? root : null;
  }
  if (index !== shown.length - 1 || !expectFrom) return null;
  const before = shown[index - 1];
  if (!mineToSend(before, meId) || expectFrom(before.body) !== failure.authorNodeId) return null;
  return Date.parse(failure.createdAt) - Date.parse(before.createdAt) <= ANSWERED_WITHIN_MS ? before : null;
}

/** A reply that needs the whole width: a table, a code block, or two or more headings (DESIGN_SPEC §4.1). */
export function isWide(body: string): boolean {
  if (/^\s*```/m.test(body)) return true;
  if (/^\s*\|?.*\|.*\n\s*\|?\s*:?-{2,}/m.test(body)) return true;
  return (body.match(/^#{1,6}\s/gm) ?? []).length >= 2;
}

/**
 * Replies still being written, then one activity line per node at work, after
 * the messages. Kept apart so a new word re-renders only its own row.
 *
 * - A reply being written shows its steps and its words; until its first
 *   words, the activity line under it says what it does ("Reading auth.ts…").
 * - A node thinking (a pending turn from Send, or the server's status) and
 *   not writing yet shows its activity line: "Thinking…".
 * - A node waiting on a card shows "Waiting for your answer". Once the card
 *   is answered (here, or anywhere: `cardOpen` says false) it is working
 *   again, before the server says so.
 */
export function liveItems(
  drafts: readonly NodeLiveMessage[],
  statuses: readonly NodeLiveStatus[],
  nodes: ReadonlyMap<string, NodeInfo>,
  cardOpen: (cardId: string) => boolean = () => true,
  /** The stream is down: every node at work says "Reconnecting…", a reply mid-stream and a wait too (§4.2). */
  reconnecting = false,
): TimelineItem[] {
  const waiting = new Set(statuses.filter((row) => row.state === 'waiting' && (!row.cardId || cardOpen(row.cardId))).map((row) => row.nodeId));
  const items: TimelineItem[] = drafts.flatMap((draft) =>
    // Nothing written or done yet: there is nothing to show but the activity line.
    !draft.text && !draft.tools.length ? [] : [{ type: 'draft' as const, key: draft.id, draft, node: nodes.get(draft.nodeId) ?? null, waiting: waiting.has(draft.nodeId) }],
  );
  const working = new Map<string, { since: number | null; cardId: string | null; waiting: boolean }>();
  for (const status of statuses) working.set(status.nodeId, { since: status.since ?? status.at, cardId: status.cardId, waiting: waiting.has(status.nodeId) });
  // A reply being written with no status (an event missed) still shows its node at work.
  for (const draft of drafts) if (draft.endedAt === undefined && !working.has(draft.nodeId)) working.set(draft.nodeId, { since: null, cardId: null, waiting: false });
  for (const [nodeId, row] of working) {
    const live = drafts.find((draft) => draft.nodeId === nodeId && draft.endedAt === undefined);
    // Its words are arriving: the bubble streams and the activity line leaves (unless the stream is down).
    if (!row.waiting && live?.text && !reconnecting) continue;
    const text = reconnecting ? 'Reconnecting…' : row.waiting ? 'Waiting for your answer' : activityText(live);
    items.push({ type: 'activity', key: `activity:${nodeId}`, nodeId, node: nodes.get(nodeId) ?? null, text, since: row.since, waiting: row.waiting, cardId: row.waiting ? row.cardId : null, ...(reconnecting ? { reconnecting } : {}) });
  }
  return items;
}

const RUNNING_TOOL = new Set(['running', 'started', 'pending', 'active', 'calling', '']);

/** What a node at work is doing, in a few words (DESIGN_SPEC §4.3): its running tool, its own status line, else "Thinking…". */
export function activityText(draft: Pick<NodeLiveMessage, 'tools' | 'status'> | undefined): string {
  const running = draft ? [...draft.tools].reverse().find((tool) => RUNNING_TOOL.has((tool.state ?? '').toLowerCase())) : undefined;
  if (running) {
    // A path in the call's summary names the file ("Reading auth.ts…"); other words from the call say it themselves.
    const summary = running.summary?.trim() ?? '';
    const path = /^[^\s]+[/.][^\s]+$/.test(summary) ? summary : null;
    const words = describeTool(running.name, path ? { path, command: path } : null, null, true).title;
    const said = !path && summary && !/^(running|started|pending)$/i.test(summary) ? summary : words;
    return `${said.replace(/[.…]+$/, '')}…`;
  }
  const status = draft?.status?.trim();
  if (status) return /[.…!?]$/.test(status) ? status : `${status}…`;
  return 'Thinking…';
}

/** "stop" or "stop all" (the API's own words, node/stop.ts): it stops work at once, and no node answers it. */
const STOP_COMMAND = /^\/?\s*stop(?:\s+(?:all|everything|it all))?\s*[.!]*\s*$/i;

const HANDLE = /[a-z0-9][a-z0-9_-]*/iy;
const BEFORE_OK = /[\s([{"'>,;]/;

/**
 * The handles a message names, as the API reads them (`parseMentions` in hub-api `node/mentions.ts`): `@handle`
 * after a space or an opening mark, lower-cased, trailing `_` or `-` dropped; nothing inside backticks or a code
 * fence, no e-mail addresses. `everyone` and `nodes` name every node.
 */
export function mentionedHandles(text: string): string[] {
  const out: string[] = [];
  let i = 0;
  let fence = false;
  while (i < text.length) {
    if (text.startsWith('```', i)) {
      fence = !fence;
      i += 3;
      continue;
    }
    const ch = text[i];
    if (fence) {
      i += 1;
      continue;
    }
    if (ch === '`') {
      const close = text.indexOf('`', i + 1);
      i = close === -1 ? text.length : close + 1;
      continue;
    }
    if (ch === '@' && (i === 0 || BEFORE_OK.test(text[i - 1] ?? ''))) {
      HANDLE.lastIndex = i + 1;
      const match = HANDLE.exec(text);
      if (match) {
        let raw = match[0];
        while (/[_-]$/.test(raw)) raw = raw.slice(0, -1);
        const handle = raw.toLowerCase();
        if (!out.includes(handle)) out.push(handle);
        i += 1 + raw.length;
        continue;
      }
    }
    i += 1;
  }
  return out;
}

/**
 * The node of mine that will answer what I send here, so its working line shows at once; null when no reply is
 * sure to come. The API's router rules (`whoSpeaks` in hub-api `node/router.ts`), as Ensemble Node's
 * `replyExpectedFrom`: a direct chat's node, unless I name a person; in a crew the one node I name, else its
 * lead (also when I name several), and nobody when I name only people; a paused lead gives way to the manager,
 * else the first active node. A paused node wakes in its direct chat or when I name it. "stop" wakes nobody.
 */
export function replyExpectedFrom(room: Pick<NodeRoom, 'kind' | 'members' | 'leadNodeIds'>, body: string): string | null {
  if (STOP_COMMAND.test(body.trim())) return null;
  const handles = new Set(mentionedHandles(body));
  const everyone = handles.has('everyone') || handles.has('nodes');
  const nodes = room.members.filter((member) => member.kind === 'node');
  if (!nodes.length) return null;
  const namedPeople = room.members.some((member) => member.kind === 'person' && handles.has(member.handle.toLowerCase()));
  const named = nodes.filter((member) => everyone || handles.has(member.handle.toLowerCase()));
  const active = (member: (typeof nodes)[number]) => member.node.status !== 'paused';
  if (room.kind === 'dm') return namedPeople || (named.length && !named.includes(nodes[0]!)) ? null : nodes[0]!.node.id;
  if (room.kind !== 'crew') return null;
  if (named.length === 1) return named[0]!.node.id;
  if (!named.length && namedPeople) return null;
  const lead = nodes.find((member) => (member.lead || room.leadNodeIds.includes(member.node.id)) && active(member));
  const manager = nodes.find((member) => active(member) && (member.node.role ?? '').toLowerCase() === 'manager');
  return (lead ?? manager ?? nodes.find(active))?.node.id ?? null;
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
