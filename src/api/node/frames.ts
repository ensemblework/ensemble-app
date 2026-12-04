import type { QueryKey } from '@tanstack/react-query';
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

const StatusSchema = z.object({ roomId: z.string(), nodeId: z.string(), state: z.string() }).loose();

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

const draftList = (value: unknown): readonly NodeLiveMessage[] => (Array.isArray(value) ? value.filter(isDraft) : []);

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
    return false;
  }
  if (event === 'node.status') {
    const parsed = StatusSchema.safeParse(data);
    if (!parsed.success || parsed.data.state === 'thinking') return false;
    const key = nodeKeys.drafts(parsed.data.roomId);
    const drafts = draftList(client.getQueryData(key));
    const ended = endDrafts(drafts, parsed.data.nodeId, now);
    if (ended !== drafts) client.setQueryData(key, ended);
    return false;
  }
  return false;
}
