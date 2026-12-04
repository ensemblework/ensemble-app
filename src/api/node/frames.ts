import { z } from 'zod';

/**
 * One streaming reply (`node.frame`) merged into the room's message cache.
 * The chat screen is not built yet. When it loads `nodeKeys.messages(roomId)`,
 * frames update the in-progress row (id `turn:<turnId>`) instead of refetching
 * the thread on every token.
 *
 * For the Node chats area, before the chat screen ships: a `node.message`
 * event invalidates `nodeKeys.all`, and a refetch of the message list that
 * lands mid-reply replaces the array and drops the draft (later deltas then
 * start a new draft mid-sentence). Keep drafts under their own query key,
 * merge them into the list when rendering, and drop a draft by `turnId` when
 * its final message arrives. Frames from a thread (`threadRootId`) are not
 * merged here; route them to the thread view when it exists.
 */
export type NodeToolCall = { id: string; name: string; state: string; summary?: string };

export type NodeLiveMessage = {
  id: string;
  roomId: string;
  nodeId: string;
  pending: true;
  text: string;
  tools: NodeToolCall[];
  status?: string;
  refs?: unknown[];
};

const FrameSchema = z
  .object({
    roomId: z.string(),
    nodeId: z.string(),
    turnId: z.string().optional(),
    threadRootId: z.string().nullable().optional(),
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

function isRecord(value: unknown): value is { id?: unknown; roomId?: unknown; pending?: unknown; text?: unknown; tools?: unknown } {
  return Boolean(value) && typeof value === 'object';
}

function isDraft(value: unknown): value is NodeLiveMessage {
  return isRecord(value) && value.pending === true && typeof value.text === 'string' && Array.isArray(value.tools);
}

/** Room id on a frame payload, used to pick the message cache. */
export function frameRoomId(data: unknown): string | undefined {
  if (!isRecord(data) || typeof data.roomId !== 'string' || !data.roomId) return undefined;
  return data.roomId;
}

/**
 * Merge one frame into a message list already in the cache.
 * Returns the same array when there is nothing to change. Returns undefined
 * when the cache was never loaded, so a frame cannot invent a thread.
 */
export function mergeNodeFrame(cache: readonly unknown[] | undefined, data: unknown): readonly unknown[] | undefined {
  if (!cache) return undefined;
  const parsed = FrameSchema.safeParse(data);
  if (!parsed.success) return cache;
  // A reply inside a thread does not belong in the room's main list.
  if (typeof parsed.data.threadRootId === 'string' && parsed.data.threadRootId) return cache;
  const { roomId, nodeId, turnId, frame } = parsed.data;
  if (frame.type !== 'delta' && frame.type !== 'tool' && frame.type !== 'pending' && frame.type !== 'status' && frame.type !== 'refs') {
    return cache;
  }

  const id = turnId ? `turn:${turnId}` : `live:${roomId}:${nodeId}`;
  const next = cache.slice();
  const index = next.findIndex((item) => isRecord(item) && item.id === id);
  const current = index >= 0 && isDraft(next[index]) ? next[index] : undefined;
  const draft: NodeLiveMessage = current
    ? { ...current, tools: current.tools.map((tool) => ({ ...tool })) }
    : { id, roomId, nodeId, pending: true, text: '', tools: [] };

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

  if (index >= 0 && current) next[index] = draft;
  else if (index < 0) next.push(draft);
  else return cache;
  return next;
}
