import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { z } from 'zod';

import { nodeKeys } from './bootstrap';
import { upsertMessage, type MessagePage } from './messages-cache';
import { NodeMessageSchema, turnOf, type NodeMessage } from './messages-schema';

/**
 * Replies still being written (`node.frame`), kept under their own query key
 * per room (`nodeKeys.drafts(roomId)`), apart from the message list. A
 * refetch of the messages that lands mid-reply cannot drop a draft; the chat
 * shows the drafts after the messages.
 *
 * A draft ends when its node posts its reply (`node.message` of kind text
 * from that node, with the same `data.turnId` when both have one), or soon
 * after the node goes idle without posting (`node.status`). `threadRootId` on
 * a frame names the message that started the turn (almost every reply has
 * one), so it does not keep a frame out of the room's list.
 *
 * `node.message` and `node.message.updated` carry the whole message: they are
 * merged into the room's loaded messages here, so a reply appears without a
 * refetch. The event maps (`src/api/events/node-chats.ts`) still refresh the
 * chats list.
 *
 * What each node is doing in a room (`node.status`) is kept beside the drafts
 * (`nodeKeys.live(roomId)`): `thinking` shows a working row for the node at
 * once, before its first words; `waiting` (with `cardId`) shows that it
 * waits for the owner's answer on a card, until its status changes or the card
 * is answered (a frame meanwhile does not end the wait). A frame otherwise
 * means it is thinking; its reply landing or `idle` ends it. Ensemble Node
 * does the same (`live.ts`).
 *
 * A message sent here starts a **pending turn** at once (DESIGN_SPEC §4.2): a
 * thinking status for the node that will answer (`pending`, the send's
 * `clientId`), so the working line shows within a frame of Send, before the
 * server has read the room and said the node is thinking. The server's own
 * status, a frame, the node's reply or card, a line from Ensemble, Stop, a
 * failed send or `PENDING_MS` without a sign end it. A message sent while the
 * node already works is read next (`node/steering.ts` folds it into the work
 * going on): it is noted (`readsNext`) until the node posts or starts its
 * next turn, and when the turn at work ends the node gets `PENDING_GRACE_MS`
 * to start on it.
 */
export type NodeToolCall = { id: string; name: string; state: string; summary?: string };

export type NodeLiveMessage = {
  id: string;
  roomId: string;
  nodeId: string;
  turnId?: string;
  pending: true;
  text: string;
  tools: NodeToolCall[];
  status?: string;
  refs?: unknown[];
  /** When its node went idle: the draft goes once its reply arrives, or a little later. */
  endedAt?: number;
};

/** How long a draft whose node went idle stays, waiting for its reply to arrive. */
export const ENDED_DRAFT_MS = 15_000;

const FrameSchema = z
  .object({
    roomId: z.string(),
    nodeId: z.string(),
    turnId: z.string().optional(),
    frame: z
      .object({
        type: z.string(),
        text: z.string().optional(),
        refs: z.array(z.unknown()).optional(),
        call: z
          .object({
            id: z.string(),
            name: z.string(),
            state: z.string().optional(),
            summary: z.string().optional(),
          })
          .loose()
          .optional(),
      })
      .loose(),
  })
  .loose();

const StatusSchema = z.object({ roomId: z.string(), nodeId: z.string(), state: z.string(), cardId: z.string().nullable().optional().catch(null) }).loose();
/** `node.statuses`: who is thinking or waiting now, sent as each Node stream opens (hub-api `node/events.ts`). */
const SnapshotSchema = z.object({ statuses: z.array(z.unknown()) }).loose();

/**
 * A node thinking in a room, or waiting for its owner's answer on a card (`cardId`). `at`: when it last said
 * so; `since`: when this stretch of work began (the activity line's elapsed time). `pending`: the client id of
 * the message that started it, before the server confirmed anything; it ends at `expires`.
 */
export type NodeLiveStatus = { nodeId: string; state: 'thinking' | 'waiting'; cardId: string | null; at: number; since?: number; pending?: string; expires?: number };

/** A pending turn with no sign from the server for this long goes (Ensemble Node's `EXPECT_MS`). */
export const PENDING_MS = 3 * 60_000;
/** A message read next: once the turn working when it went ends, how long the node has to start on it. */
export const PENDING_GRACE_MS = 20_000;

/**
 * A status no event has renewed for this long is dropped: an `idle` missed
 * while the phone was away must not leave a node working for ever. A node
 * waits for an answer as long as its card is open (the chat checks the card).
 */
export const STALE_STATUS_MS = 10 * 60_000;

/** What `node.status` says about one node, applied to the room's statuses. Anything but thinking or waiting is idle. */
export function applyNodeStatus(list: readonly NodeLiveStatus[], status: { nodeId: string; state: string; cardId?: string | null }, now: number): readonly NodeLiveStatus[] {
  const current = list.find((row) => row.nodeId === status.nodeId);
  const rest = list.filter((row) => row.nodeId !== status.nodeId);
  // Work that goes on (thinking, then waiting, then thinking again) keeps when it began.
  const since = current?.since ?? current?.at ?? now;
  if (status.state === 'thinking') return [...rest, { nodeId: status.nodeId, state: 'thinking', cardId: null, at: now, since }];
  if (status.state === 'waiting') return [...rest, { nodeId: status.nodeId, state: 'waiting', cardId: status.cardId ?? null, at: now, since }];
  return rest.length === list.length ? list : rest;
}

/**
 * A message I sent here, that `nodeId` will answer: its working line shows at once. A node already working
 * (or waiting on me) keeps its status; the message is read next instead (`noteReadsNext`).
 */
export function startPending(list: readonly NodeLiveStatus[], nodeId: string, clientId: string, now: number, wait = PENDING_MS): readonly NodeLiveStatus[] {
  if (list.some((row) => row.nodeId === nodeId)) return list;
  return [...list, { nodeId, state: 'thinking', cardId: null, at: now, since: now, pending: clientId, expires: now + wait }];
}

/**
 * A room's statuses after the stream's snapshot (`node.statuses`): the server's word on every node it names (a
 * waiting row wins over a thinking one for the same node), and a node it does not name is idle; a pending turn
 * stays until its node is named (the server took over) or it ends by its own rules.
 */
export function applySnapshot(list: readonly NodeLiveStatus[], rows: readonly { nodeId: string; state: string; cardId?: string | null }[], now: number): readonly NodeLiveStatus[] {
  const byNode = new Map<string, { nodeId: string; state: string; cardId?: string | null }>();
  for (const row of rows) {
    if (row.state !== 'thinking' && row.state !== 'waiting') continue;
    if (byNode.get(row.nodeId)?.state === 'waiting') continue;
    byNode.set(row.nodeId, row);
  }
  // A pending turn stays (a named node's is replaced below, keeping when its work began); others only if named.
  let next: readonly NodeLiveStatus[] = list.filter((row) => row.pending || byNode.has(row.nodeId));
  for (const row of byNode.values()) next = applyNodeStatus(next, row, now);
  return next.length === list.length && next.every((row, index) => row === list[index]) ? list : next;
}

/** The pending turn a send started, gone (the send failed). */
export function dropPending(list: readonly NodeLiveStatus[], clientId: string): readonly NodeLiveStatus[] {
  const next = list.filter((row) => row.pending !== clientId);
  return next.length === list.length ? list : next;
}

/**
 * Pending turns a newly read list of messages has answered: the node posted (a reply, a card, an error) after my
 * message, or Ensemble did (a stop, a brake). Matched by `seq` once my message is in, so the phone's clock does
 * not matter.
 */
export function settlePending(list: readonly NodeLiveStatus[], messages: readonly Pick<NodeMessage, 'authorKind' | 'authorNodeId' | 'kind' | 'clientId' | 'seq'>[]): readonly NodeLiveStatus[] {
  if (!list.some((row) => row.pending)) return list;
  const next = list.filter((row) => {
    if (!row.pending) return true;
    const mine = messages.find((message) => message.clientId === row.pending && message.authorKind === 'human');
    if (!mine) return true;
    return !messages.some((message) => message.seq > mine.seq && (message.authorKind === 'system' || message.authorNodeId === row.nodeId));
  });
  return next.length === list.length ? list : next;
}

/**
 * A frame from a node: it is thinking (writing, or using a tool). A node that
 * waits on a card still waits (a parallel tool call can finish meanwhile), as
 * on Ensemble Node's web: only its next status, or the card answered, ends that.
 */
export function touchStatus(list: readonly NodeLiveStatus[], nodeId: string, now: number): readonly NodeLiveStatus[] {
  const current = list.find((row) => row.nodeId === nodeId);
  if (current?.state === 'waiting') return list;
  if (current?.state === 'thinking' && !current.pending && now - current.at < 1000) return list;
  return applyNodeStatus(list, { nodeId, state: 'thinking' }, now);
}

/**
 * A message landed. The node's reply (or an error) ends its thinking; its card ends only a pending turn (the
 * server says when it waits); a line from Ensemble (a stop, a brake) ends every pending turn here.
 */
export function statusAfterMessage(list: readonly NodeLiveStatus[], message: Pick<NodeMessage, 'authorKind' | 'authorNodeId' | 'kind'>): readonly NodeLiveStatus[] {
  let next = list;
  if (message.authorKind === 'system') next = list.filter((row) => !row.pending);
  else if (message.authorNodeId && (message.kind === 'text' || message.kind === 'error')) next = list.filter((row) => !(row.nodeId === message.authorNodeId && row.state === 'thinking'));
  else if (message.authorNodeId) next = list.filter((row) => !(row.nodeId === message.authorNodeId && row.pending));
  return next.length === list.length ? list : next;
}

/** Statuses nothing renewed for `STALE_STATUS_MS` (thinking), pending turns past their time, or whose wait is over. */
export function pruneStatuses(list: readonly NodeLiveStatus[], now: number, after = STALE_STATUS_MS): readonly NodeLiveStatus[] {
  const next = list.filter((row) => (row.pending ? now < (row.expires ?? row.at + PENDING_MS) : row.state === 'waiting' || now - row.at < after));
  return next.length === list.length ? list : next;
}

/** Messages sent while their node worked, by client id: read next, until the node's next turn or message after them. */
export type ReadsNext = Readonly<Record<string, { nodeId: string; at: number }>>;

/** A message sent while `nodeId` works here: it reads it next. */
export function noteReadsNext(map: ReadsNext, clientId: string, nodeId: string, now: number): ReadsNext {
  return { ...map, [clientId]: { nodeId, at: now } };
}

/** The node started a turn or posted after these messages went: they are no longer waiting to be read. */
export function readsNextAfter(map: ReadsNext, nodeId: string, now: number): ReadsNext {
  const left = Object.entries(map).filter(([, row]) => !(row.nodeId === nodeId && now > row.at));
  return left.length === Object.keys(map).length ? map : Object.fromEntries(left);
}

function isRecord(value: unknown): value is { id?: unknown; roomId?: unknown; pending?: unknown; text?: unknown; tools?: unknown } {
  return Boolean(value) && typeof value === 'object';
}

function isDraft(value: unknown): value is NodeLiveMessage {
  return isRecord(value) && value.pending === true && typeof value.text === 'string' && Array.isArray(value.tools);
}

/** Room id on a frame payload, used to pick the drafts cache. */
export function frameRoomId(data: unknown): string | undefined {
  if (!isRecord(data) || typeof data.roomId !== 'string' || !data.roomId) return undefined;
  return data.roomId;
}

/**
 * Merge one frame into a room's drafts. Returns the same array when there is
 * nothing to change, so the cache (and the screen) stay as they are.
 */
export function mergeNodeFrame(cache: readonly unknown[] | undefined, data: unknown): readonly unknown[] {
  const current = cache ?? [];
  const parsed = FrameSchema.safeParse(data);
  if (!parsed.success) return current;
  const { roomId, nodeId, turnId, frame } = parsed.data;
  if (frame.type !== 'delta' && frame.type !== 'tool' && frame.type !== 'pending' && frame.type !== 'status' && frame.type !== 'refs') {
    return current;
  }

  const id = turnId ? `turn:${turnId}` : `live:${roomId}:${nodeId}`;
  const next = current.slice();
  const index = next.findIndex((item) => isRecord(item) && item.id === id);
  const existing = index >= 0 && isDraft(next[index]) ? next[index] : undefined;
  const draft: NodeLiveMessage = existing
    ? { ...existing, tools: existing.tools.map((tool) => ({ ...tool })) }
    : { id, roomId, nodeId, ...(turnId ? { turnId } : {}), pending: true, text: '', tools: [] };
  // A frame after the node went idle means it is writing again.
  delete draft.endedAt;

  if (frame.type === 'delta' && frame.text) draft.text += frame.text;
  if ((frame.type === 'tool' || frame.type === 'pending') && frame.call) {
    const call = frame.call;
    const tool: NodeToolCall = { id: call.id, name: call.name, state: call.state ?? '', ...(call.summary ? { summary: call.summary } : {}) };
    const toolIndex = draft.tools.findIndex((item) => item.id === tool.id);
    if (toolIndex >= 0) draft.tools[toolIndex] = tool;
    else draft.tools.push(tool);
  }
  if (frame.type === 'status' && frame.text) draft.status = frame.text;
  if (frame.type === 'refs' && frame.refs) draft.refs = frame.refs;

  if (index >= 0 && existing) next[index] = draft;
  else if (index < 0) next.push(draft);
  else return current;
  return next;
}

/** The reply a draft was writing has arrived: its drafts go. Cards the turn posts on the way (approvals, files) keep it. */
export function dropDraftsFor(drafts: readonly NodeLiveMessage[], message: Pick<NodeMessage, 'authorNodeId' | 'kind' | 'data'>): readonly NodeLiveMessage[] {
  if (!message.authorNodeId || message.kind !== 'text') return drafts;
  const turnId = turnOf(message);
  const next = drafts.filter((draft) => !(draft.nodeId === message.authorNodeId && (!turnId || !draft.turnId || draft.turnId === turnId)));
  return next.length === drafts.length ? drafts : next;
}

/** A node went idle: its drafts are marked ended (and pruned a little later). */
export function endDrafts(drafts: readonly NodeLiveMessage[], nodeId: string, now: number): readonly NodeLiveMessage[] {
  if (!drafts.some((draft) => draft.nodeId === nodeId && draft.endedAt === undefined)) return drafts;
  return drafts.map((draft) => (draft.nodeId === nodeId && draft.endedAt === undefined ? { ...draft, endedAt: now } : draft));
}

/** Ended drafts whose reply never came (the turn posted nothing, or posted elsewhere). */
export function pruneDrafts(drafts: readonly NodeLiveMessage[], now: number, after = ENDED_DRAFT_MS): readonly NodeLiveMessage[] {
  const next = drafts.filter((draft) => draft.endedAt === undefined || now - draft.endedAt < after);
  return next.length === drafts.length ? drafts : next;
}

/** Drafts whose reply is already in a list of messages (after a refetch). */
export function settleDrafts(drafts: readonly NodeLiveMessage[], messages: readonly Pick<NodeMessage, 'authorNodeId' | 'kind' | 'data'>[]): readonly NodeLiveMessage[] {
  const turns = new Set(messages.filter((row) => row.authorNodeId && row.kind === 'text').map((row) => turnOf(row)).filter(Boolean));
  if (!turns.size) return drafts;
  const next = drafts.filter((draft) => !(draft.turnId && turns.has(draft.turnId)));
  return next.length === drafts.length ? drafts : next;
}

/** The part of the query client the stream needs (a `QueryClient`, or a stand-in in tests). */
export interface StreamCache {
  getQueryData(key: QueryKey): unknown;
  setQueryData(key: QueryKey, data: unknown): unknown;
}

/**
 * The Node stream opened again after a gap: what nodes were doing may have
 * changed unseen, so every room forgets it. The next frame or status brings
 * a working row back. A pending turn stays: it is this phone's own, and the
 * messages read again on reconnect settle it (`settlePending`).
 */
export function forgetStatuses(client: Pick<QueryClient, 'setQueriesData'>): void {
  client.setQueriesData({ queryKey: nodeKeys.liveAll() }, (value: unknown) => {
    if (!Array.isArray(value) || !value.length) return value;
    const kept = statusList(value).filter((row) => row.pending);
    return kept.length === value.length ? value : kept;
  });
}

/** Messages read next in a room (`noteReadsNext`), kept on the phone only. */
export const readsNextKey = (roomId: string) => [...nodeKeys.all, 'reads-next', roomId] as const;

export const readsNextOf = (value: unknown): ReadsNext => (value && typeof value === 'object' && !Array.isArray(value) ? (value as ReadsNext) : {});

/** The node did something in this room: what was sent to it while it worked has been read. */
function touchReadsNext(client: StreamCache, roomId: string, nodeId: string, now: number) {
  const key = readsNextKey(roomId);
  const current = readsNextOf(client.getQueryData(key));
  const next = readsNextAfter(current, nodeId, now);
  if (next !== current) client.setQueryData(key, next);
}

/** Sent here: the working line of the node that answers shows at once, or the message is read next by a node already at work. */
export function startPendingTurn(client: StreamCache, roomId: string, nodeId: string, clientId: string, now = Date.now()): void {
  const busy = statusList(client.getQueryData(nodeKeys.live(roomId))).some((row) => row.nodeId === nodeId && !row.pending);
  const writing = draftList(client.getQueryData(nodeKeys.drafts(roomId))).some((draft) => draft.nodeId === nodeId && draft.endedAt === undefined);
  if (busy || writing) {
    const key = readsNextKey(roomId);
    client.setQueryData(key, noteReadsNext(readsNextOf(client.getQueryData(key)), clientId, nodeId, now));
    return;
  }
  setStatuses(client, roomId, (list) => startPending(list, nodeId, clientId, now));
}

/** The send failed: its pending turn goes, and nothing waits to read it. */
export function endPendingTurn(client: StreamCache, roomId: string, clientId: string): void {
  setStatuses(client, roomId, (list) => dropPending(list, clientId));
  const key = readsNextKey(roomId);
  const current = readsNextOf(client.getQueryData(key));
  if (current[clientId]) {
    const { [clientId]: _gone, ...rest } = current;
    client.setQueryData(key, rest);
  }
}

/** Stop: nothing works here any more, as far as the screen goes (the server's next status says otherwise). */
export function stopRoomWork(client: StreamCache, roomId: string): void {
  const key = nodeKeys.live(roomId);
  if (statusList(client.getQueryData(key)).length) client.setQueryData(key, []);
  if (Object.keys(readsNextOf(client.getQueryData(readsNextKey(roomId)))).length) client.setQueryData(readsNextKey(roomId), {});
}

/** The room's messages were read again: pending turns they answer go. */
export function settlePendingTurns(client: StreamCache, roomId: string, messages: Parameters<typeof settlePending>[1]): void {
  setStatuses(client, roomId, (list) => settlePending(list, messages));
}

const draftList = (value: unknown): readonly NodeLiveMessage[] => (Array.isArray(value) ? value.filter(isDraft) : []);

const isStatus = (value: unknown): value is NodeLiveStatus =>
  Boolean(value) && typeof value === 'object' && typeof (value as NodeLiveStatus).nodeId === 'string' && ((value as NodeLiveStatus).state === 'thinking' || (value as NodeLiveStatus).state === 'waiting');
export const statusList = (value: unknown): readonly NodeLiveStatus[] => (Array.isArray(value) ? value.filter(isStatus) : []);

function setStatuses(client: StreamCache, roomId: string, change: (list: readonly NodeLiveStatus[]) => readonly NodeLiveStatus[]) {
  const key = nodeKeys.live(roomId);
  const current = statusList(client.getQueryData(key));
  const next = change(current);
  if (next !== current) client.setQueryData(key, next);
}

/**
 * The Node stream's message events, applied to the caches. Returns true when
 * the event is fully handled here (a frame: it never invalidates anything);
 * false lets the caller refresh the queries the event maps list.
 */
export function applyNodeStreamEvent(client: StreamCache, event: string, data: unknown, now = Date.now()): boolean {
  if (event === 'node.frame') {
    const roomId = frameRoomId(data);
    if (!roomId) return true;
    const key = nodeKeys.drafts(roomId);
    const current = draftList(client.getQueryData(key));
    const next = mergeNodeFrame(current, data);
    if (next !== current) client.setQueryData(key, next);
    const nodeId = isRecord(data) && typeof (data as { nodeId?: unknown }).nodeId === 'string' ? (data as { nodeId: string }).nodeId : null;
    if (nodeId && next !== current) setStatuses(client, roomId, (list) => touchStatus(list, nodeId, now));
    return true;
  }
  if (event === 'node.message' || event === 'node.message.updated') {
    const parsed = NodeMessageSchema.safeParse(data);
    if (!parsed.success) return false;
    const message = parsed.data;
    const key = nodeKeys.messages(message.roomId);
    const page = client.getQueryData(key) as MessagePage | undefined;
    const next = upsertMessage(page, message);
    if (next) client.setQueryData(key, next);
    const draftsKey = nodeKeys.drafts(message.roomId);
    const drafts = draftList(client.getQueryData(draftsKey));
    const kept = dropDraftsFor(drafts, message);
    if (kept !== drafts) client.setQueryData(draftsKey, kept);
    if (event === 'node.message') {
      setStatuses(client, message.roomId, (list) => statusAfterMessage(list, message));
      if (message.authorNodeId) touchReadsNext(client, message.roomId, message.authorNodeId, now);
    }
    return false;
  }
  if (event === 'node.statuses') {
    // The stream just opened: who works or waits now, which no event would tell (a node blocked on an ask sends none).
    const parsed = SnapshotSchema.safeParse(data);
    if (!parsed.success) return true;
    const rows = parsed.data.statuses.flatMap((row) => {
      const status = StatusSchema.safeParse(row);
      return status.success ? [status.data] : [];
    });
    const rooms = new Set(rows.map((row) => row.roomId));
    for (const roomId of rooms) setStatuses(client, roomId, (list) => applySnapshot(list, rows.filter((row) => row.roomId === roomId), now));
    return true;
  }
  if (event === 'node.status') {
    const parsed = StatusSchema.safeParse(data);
    if (!parsed.success) return false;
    const { roomId, nodeId, state, cardId } = parsed.data;
    setStatuses(client, roomId, (list) => applyNodeStatus(list, { nodeId, state, cardId }, now));
    // Thinking, or waiting on its owner's answer (its words so far stay): the drafts go on. Idle ends them.
    if (state === 'thinking' || state === 'waiting') {
      // A new turn starts: what was sent while the last one worked is being read.
      if (state === 'thinking') touchReadsNext(client, roomId, nodeId, now);
      return false;
    }
    // The turn that was working when a message went has ended: the next one, for that message, starts in moments,
    // unless that turn already answered it (its reply is in).
    const waitingToRead = Object.entries(readsNextOf(client.getQueryData(readsNextKey(roomId)))).find(([, row]) => row.nodeId === nodeId);
    if (waitingToRead) {
      touchReadsNext(client, roomId, nodeId, now);
      const loaded = (client.getQueryData(nodeKeys.messages(roomId)) as MessagePage | undefined)?.messages ?? [];
      setStatuses(client, roomId, (list) => settlePending(startPending(list, nodeId, waitingToRead[0], now, PENDING_GRACE_MS), loaded));
    }
    const key = nodeKeys.drafts(roomId);
    const drafts = draftList(client.getQueryData(key));
    const ended = endDrafts(drafts, nodeId, now);
    if (ended !== drafts) client.setQueryData(key, ended);
    return false;
  }
  return false;
}
