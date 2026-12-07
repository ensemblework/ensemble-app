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

/** A node thinking in a room, or waiting for its owner's answer on a card (`cardId`). `at`: when it last said so. */
export type NodeLiveStatus = { nodeId: string; state: 'thinking' | 'waiting'; cardId: string | null; at: number };

/**
 * A status no event has renewed for this long is dropped: an `idle` missed
 * while the phone was away must not leave a node working for ever. A node
 * waits for an answer as long as its card is open (the chat checks the card).
 */
export const STALE_STATUS_MS = 10 * 60_000;

/** What `node.status` says about one node, applied to the room's statuses. Anything but thinking or waiting is idle. */
export function applyNodeStatus(list: readonly NodeLiveStatus[], status: { nodeId: string; state: string; cardId?: string | null }, now: number): readonly NodeLiveStatus[] {
  const rest = list.filter((row) => row.nodeId !== status.nodeId);
  if (status.state === 'thinking') return [...rest, { nodeId: status.nodeId, state: 'thinking', cardId: null, at: now }];
  if (status.state === 'waiting') return [...rest, { nodeId: status.nodeId, state: 'waiting', cardId: status.cardId ?? null, at: now }];
  return rest.length === list.length ? list : rest;
}

/**
 * A frame from a node: it is thinking (writing, or using a tool). A node that
 * waits on a card still waits (a parallel tool call can finish meanwhile), as
 * on Ensemble Node's web: only its next status, or the card answered, ends that.
 */
export function touchStatus(list: readonly NodeLiveStatus[], nodeId: string, now: number): readonly NodeLiveStatus[] {
  const current = list.find((row) => row.nodeId === nodeId);
  if (current?.state === 'waiting') return list;
  if (current?.state === 'thinking' && now - current.at < 1000) return list;
  return applyNodeStatus(list, { nodeId, state: 'thinking' }, now);
}

/** A node's reply landed: it is no longer thinking (it may still wait on a card). */
export function statusAfterMessage(list: readonly NodeLiveStatus[], message: Pick<NodeMessage, 'authorNodeId' | 'kind'>): readonly NodeLiveStatus[] {
  if (!message.authorNodeId || message.kind !== 'text') return list;
  const next = list.filter((row) => !(row.nodeId === message.authorNodeId && row.state === 'thinking'));
  return next.length === list.length ? list : next;
}

/** Statuses nothing renewed for `STALE_STATUS_MS` (thinking), or whose wait is over. */
export function pruneStatuses(list: readonly NodeLiveStatus[], now: number, after = STALE_STATUS_MS): readonly NodeLiveStatus[] {
  const next = list.filter((row) => row.state === 'waiting' || now - row.at < after);
  return next.length === list.length ? list : next;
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
 * a working row back.
 */
export function forgetStatuses(client: Pick<QueryClient, 'setQueriesData'>): void {
  client.setQueriesData({ queryKey: nodeKeys.liveAll() }, (value: unknown) => (Array.isArray(value) && value.length ? [] : value));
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
    if (event === 'node.message') setStatuses(client, message.roomId, (list) => statusAfterMessage(list, message));
    return false;
  }
  if (event === 'node.status') {
    const parsed = StatusSchema.safeParse(data);
    if (!parsed.success) return false;
    const { roomId, nodeId, state, cardId } = parsed.data;
    setStatuses(client, roomId, (list) => applyNodeStatus(list, { nodeId, state, cardId }, now));
    // Thinking, or waiting on its owner's answer (its words so far stay): the drafts go on. Idle ends them.
    if (state === 'thinking' || state === 'waiting') return false;
    const key = nodeKeys.drafts(roomId);
    const drafts = draftList(client.getQueryData(key));
    const ended = endDrafts(drafts, nodeId, now);
    if (ended !== drafts) client.setQueryData(key, ended);
    return false;
  }
  return false;
}
