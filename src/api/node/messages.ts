import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';

import { apiFetch, ApiError } from '../client';
import { config } from '../config';
import { withMockAnswers } from './approvals-mock';
import { nodeKeys, type Bootstrap } from './bootstrap';
import { applyNodeStreamEvent, pruneDrafts, pruneStatuses, settleDrafts, statusList, ENDED_DRAFT_MS, type NodeLiveMessage, type NodeLiveStatus } from './frames';
import {
  appendLocal,
  mergeLatestPage,
  oldestSeq,
  optimisticMessage,
  PAGE_SIZE,
  prependOlder,
  setLocalState,
  upsertMessage,
  type MessagePage,
  type SendInput,
} from './messages-cache';
import { NodeMessageSchema, type ChatMessage, type NodeMessage } from './messages-schema';
import { mockMessages, mockReplyFor } from '@/mocks/node';

/**
 * One conversation: its messages (newest page first, older pages on scroll),
 * the replies still streaming, and every action on a message.
 * Server: `apps/hub-api/src/node/routes.ts` (`/api/node/rooms/:id/messages`,
 * `/read`, `/stop`, `/pins`, `/api/node/messages/:id`, `/reactions`) and
 * `node/trace-routes.ts`. Live events patch the same caches (`frames.ts`).
 */

const MessageListSchema = z.object({ messages: z.array(NodeMessageSchema) }).loose();
const SentSchema = z.object({ message: NodeMessageSchema }).loose();

export function fetchMessages(roomId: string, options: { before?: number; limit?: number }, signal?: AbortSignal): Promise<NodeMessage[]> {
  const params = new URLSearchParams({ limit: String(options.limit ?? PAGE_SIZE) });
  if (options.before !== undefined) params.set('before', String(options.before));
  return apiFetch(`/api/node/rooms/${encodeURIComponent(roomId)}/messages?${params.toString()}`, { schema: MessageListSchema, signal }).then((r) => r.messages);
}

/** The room's messages, oldest first, with a loader for older ones. */
export function useRoomMessages(roomId: string) {
  const client = useQueryClient();
  const key = nodeKeys.messages(roomId);
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const cached = client.getQueryData<MessagePage>(key);
      // Mock mode keeps what this session sent: the fixture is only the start.
      if (config.useMocks) {
        // Needs me's answers this session show on the cards, as the server would update them.
        const page = cached ?? { messages: mockMessages(roomId), hasOlder: false };
        const messages = withMockAnswers(page.messages);
        return messages === page.messages ? page : { ...page, messages };
      }
      const fetched = await fetchMessages(roomId, {}, signal);
      const draftsKey = nodeKeys.drafts(roomId);
      const drafts = client.getQueryData<readonly NodeLiveMessage[]>(draftsKey);
      if (drafts?.length) {
        const settled = settleDrafts(drafts, fetched);
        if (settled !== drafts) client.setQueryData(draftsKey, settled);
      }
      return mergeLatestPage(client.getQueryData<MessagePage>(key), fetched);
    },
    staleTime: config.useMocks ? Infinity : 30_000,
  });

  const [loadingOlder, setLoadingOlder] = useState(false);
  const busy = useRef(false);
  const loadOlder = useCallback(async () => {
    const page = client.getQueryData<MessagePage>(key);
    const before = oldestSeq(page);
    if (busy.current || !page?.hasOlder || before === null || config.useMocks) return;
    busy.current = true;
    setLoadingOlder(true);
    try {
      const older = await fetchMessages(roomId, { before });
      client.setQueryData<MessagePage>(key, (current) => prependOlder(current, older));
    } catch {
      // Scrolling up again tries again.
    } finally {
      busy.current = false;
      setLoadingOlder(false);
    }
    // `key` is derived from roomId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, roomId]);

  return { ...query, loadOlder, loadingOlder };
}

/** Replies still being written in this room. Ended drafts are pruned after a short wait. */
export function useRoomDrafts(roomId: string): readonly NodeLiveMessage[] {
  const client = useQueryClient();
  const key = nodeKeys.drafts(roomId);
  const { data } = useQuery({
    queryKey: key,
    // Drafts exist only in the cache; an invalidation must not empty them.
    queryFn: () => client.getQueryData<readonly NodeLiveMessage[]>(key) ?? [],
    initialData: () => client.getQueryData<readonly NodeLiveMessage[]>(key) ?? [],
    staleTime: Infinity,
    gcTime: 10 * 60_000,
  });
  const drafts = data ?? [];
  const ended = drafts.some((draft) => draft.endedAt !== undefined);
  useEffect(() => {
    if (!ended) return;
    const timer = setInterval(() => {
      const current = client.getQueryData<readonly NodeLiveMessage[]>(key) ?? [];
      const next = pruneDrafts(current, Date.now());
      if (next !== current) client.setQueryData(key, next);
    }, ENDED_DRAFT_MS / 3);
    return () => clearInterval(timer);
    // `key` is derived from roomId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, roomId, ended]);
  return drafts;
}

/**
 * What each node is doing in this room (`node.status`): thinking, or waiting
 * for an answer on a card. Kept on the phone only; a thinking status nothing
 * renewed for a while is dropped (`pruneStatuses`).
 */
export function useRoomStatuses(roomId: string): readonly NodeLiveStatus[] {
  const client = useQueryClient();
  const key = nodeKeys.live(roomId);
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => statusList(client.getQueryData(key)),
    initialData: () => statusList(client.getQueryData(key)),
    staleTime: Infinity,
    gcTime: 10 * 60_000,
  });
  const statuses = data ?? EMPTY_STATUSES;
  const thinking = statuses.some((row) => row.state === 'thinking');
  useEffect(() => {
    if (!thinking) return;
    const timer = setInterval(() => {
      const current = statusList(client.getQueryData(key));
      const next = pruneStatuses(current, Date.now());
      if (next !== current) client.setQueryData(key, next);
    }, 60_000);
    return () => clearInterval(timer);
    // `key` is derived from roomId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, roomId, thinking]);
  return statuses;
}

const EMPTY_STATUSES: readonly NodeLiveStatus[] = [];

// ── Sending ──────────────────────────────────────────────────────────────────

type SendVariables = SendInput & { meId: string };

/**
 * Sends a message at once with a `clientId`: it shows straight away, the
 * server's copy replaces it (by the response or the live event, whichever
 * comes first), and a failure keeps it with Retry.
 */
export function useSendMessage(roomId: string) {
  const client = useQueryClient();
  const key = nodeKeys.messages(roomId);
  return useMutation({
    mutationFn: async ({ meId: _me, ...input }: SendVariables): Promise<NodeMessage> => {
      if (config.useMocks) return mockSend(client, roomId, input);
      const body: Record<string, unknown> = { body: input.body, clientId: input.clientId };
      if (input.replyTo) body.replyToId = input.replyTo.id;
      if (input.files?.length) body.files = input.files.map((file) => file.id);
      const sent = await apiFetch(`/api/node/rooms/${encodeURIComponent(roomId)}/messages`, { method: 'POST', body, schema: SentSchema });
      return sent.message;
    },
    onMutate: async ({ meId, ...input }) => {
      // A refetch already running would land without this message; the first load is left to finish, and keeps it.
      if (client.getQueryData(key)) await client.cancelQueries({ queryKey: key });
      client.setQueryData<MessagePage>(key, (page) => appendLocal(page, optimisticMessage(roomId, meId, input)));
    },
    onSuccess: (message) => {
      client.setQueryData<MessagePage>(key, (page) => upsertMessage(page, message) ?? page);
    },
    onError: (error, { clientId }) => {
      client.setQueryData<MessagePage>(key, (page) => setLocalState(page, clientId, { sending: false, failed: sendError(error) }));
    },
    onSettled: () => client.invalidateQueries({ queryKey: nodeKeys.bootstrap() }),
  });
}

function sendError(error: unknown): string {
  if (error instanceof ApiError && error.status === 403 && /verif/i.test(error.message)) return 'Verify your email to talk to nodes.';
  if (error instanceof ApiError) return error.message;
  return 'Not sent. Check the connection.';
}

/** The message a local copy will be sent as again (Retry). */
export function retryInput(message: ChatMessage): SendInput | null {
  if (!message.local || !message.clientId) return null;
  const data = message.data as { replyTo?: SendInput['replyTo']; files?: SendInput['files'] };
  return { body: message.body, clientId: message.clientId, replyTo: data.replyTo ?? null, files: data.files };
}

// ── Read, stop ───────────────────────────────────────────────────────────────

/** Marks the room read up to a message (`{seq}`), and clears its unread count at once. */
export function useMarkRead(roomId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (seq: number) => (config.useMocks ? Promise.resolve(undefined) : apiFetch(`/api/node/rooms/${encodeURIComponent(roomId)}/read`, { method: 'POST', body: { seq } })),
    onMutate: async () => {
      await client.cancelQueries({ queryKey: nodeKeys.bootstrap() });
      client.setQueryData<Bootstrap>(nodeKeys.bootstrap(), (boot) => (boot ? { ...boot, rooms: boot.rooms.map((room) => (room.id === roomId ? { ...room, unread: 0 } : room)) } : boot));
    },
    // The new message's own refresh may have read the list before this read landed.
    onSettled: () => client.invalidateQueries({ queryKey: nodeKeys.bootstrap() }),
  });
}

const StopSchema = z.object({ stopped: z.number(), line: z.string().optional() }).loose();

/** Stops what my nodes do in this conversation: replies, plans and the runs they started. */
export function useStopRoom(roomId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => (config.useMocks ? mockStop(client, roomId) : apiFetch(`/api/node/rooms/${encodeURIComponent(roomId)}/stop`, { method: 'POST', body: {}, schema: StopSchema })),
    onSuccess: () => {
      // The replies being written stop with it.
      client.setQueryData<readonly NodeLiveMessage[]>(nodeKeys.drafts(roomId), (drafts) => (drafts ?? []).map((draft) => ({ ...draft, endedAt: draft.endedAt ?? Date.now() })));
    },
  });
}

// ── Message actions ──────────────────────────────────────────────────────────

/** Adds my reaction, or takes it back. */
export function useReact(roomId: string) {
  const client = useQueryClient();
  const key = nodeKeys.messages(roomId);
  return useMutation({
    mutationFn: ({ message, emoji, meId }: { message: NodeMessage; emoji: string; meId: string }) =>
      config.useMocks
        ? Promise.resolve(toggleReaction(message, emoji, meId))
        : apiFetch(`/api/node/messages/${encodeURIComponent(message.id)}/reactions`, { method: 'POST', body: { emoji }, schema: SentSchema }).then((r) => r.message),
    onSuccess: (message) => client.setQueryData<MessagePage>(key, (page) => upsertMessage(page, message) ?? page),
  });
}

/** A message with my reaction toggled (mock mode; the server does this itself). */
export function toggleReaction(message: NodeMessage, emoji: string, meId: string): NodeMessage {
  const reactions = { ...((message.data.reactions ?? {}) as Record<string, string[]>) };
  const who = new Set(reactions[emoji] ?? []);
  if (who.has(meId)) who.delete(meId);
  else who.add(meId);
  if (who.size) reactions[emoji] = [...who];
  else delete reactions[emoji];
  return { ...message, data: { ...message.data, reactions } };
}

/** Deletes one of my messages: its text goes, a "deleted" line stays. */
export function useDeleteMessage(roomId: string) {
  const client = useQueryClient();
  const key = nodeKeys.messages(roomId);
  return useMutation({
    mutationFn: (message: NodeMessage) => (config.useMocks ? Promise.resolve(undefined) : apiFetch(`/api/node/messages/${encodeURIComponent(message.id)}`, { method: 'DELETE' })),
    onSuccess: (_result, message) => {
      const deleted: NodeMessage = { ...message, body: '', data: { ...message.data, deleted: true, files: undefined, reactions: undefined } };
      client.setQueryData<MessagePage>(key, (page) => upsertMessage(page, deleted) ?? page);
    },
  });
}

const PinsSchema = z.object({ messages: z.array(NodeMessageSchema) }).loose();
const PinnedRoomSchema = z.object({ room: z.object({ id: z.string(), pinned: z.array(z.string()) }).loose() }).loose();

/** The room's pinned messages, newest pin first. `enabled: false` waits (a profile asks only when the room has pins). */
export function usePins(roomId: string, { enabled = true }: { enabled?: boolean } = {}) {
  const client = useQueryClient();
  return useQuery({
    queryKey: nodeKeys.pins(roomId),
    enabled,
    queryFn: ({ signal }) => {
      if (config.useMocks) {
        const pinned = client.getQueryData<Bootstrap>(nodeKeys.bootstrap())?.rooms.find((room) => room.id === roomId)?.pinned ?? [];
        const page = client.getQueryData<MessagePage>(nodeKeys.messages(roomId));
        return Promise.resolve(pinned.flatMap((id) => page?.messages.filter((row) => row.id === id) ?? []));
      }
      return apiFetch(`/api/node/rooms/${encodeURIComponent(roomId)}/pins`, { schema: PinsSchema, signal }).then((r) => r.messages);
    },
  });
}

/** Pins or unpins a message everyone in the room can read. */
export function usePin(roomId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ messageId, pinned }: { messageId: string; pinned: boolean }): Promise<string[]> => {
      if (config.useMocks) {
        const current = client.getQueryData<Bootstrap>(nodeKeys.bootstrap())?.rooms.find((room) => room.id === roomId)?.pinned ?? [];
        return pinned ? [messageId, ...current.filter((id) => id !== messageId)] : current.filter((id) => id !== messageId);
      }
      const result = await apiFetch(`/api/node/rooms/${encodeURIComponent(roomId)}/pins`, { method: 'POST', body: { messageId, pinned }, schema: PinnedRoomSchema });
      return result.room.pinned;
    },
    onSuccess: (pinned) => {
      client.setQueryData<Bootstrap>(nodeKeys.bootstrap(), (boot) => (boot ? { ...boot, rooms: boot.rooms.map((room) => (room.id === roomId ? { ...room, pinned } : room)) } : boot));
      void client.invalidateQueries({ queryKey: nodeKeys.pins(roomId) });
    },
  });
}

// ── Trace ────────────────────────────────────────────────────────────────────

const TraceSchema = z
  .object({
    turn: z.object({ status: z.string(), outcome: z.string().nullable().optional(), model: z.string().nullable(), createdAt: z.string(), finishedAt: z.string().nullable(), error: z.string().nullable() }).loose(),
    trace: z
      .object({
        modelReported: z.string().nullable().optional(),
        tokensIn: z.number().nullable().optional(),
        tokensOut: z.number().nullable().optional(),
        calls: z.array(z.unknown()).optional(),
      })
      .loose()
      .nullable(),
  })
  .loose();
export type TurnTrace = z.infer<typeof TraceSchema>;

/** A node turn's trace (its owner only): `GET /api/node/turns/:turnId/trace`. */
export function fetchTurnTrace(turnId: string): Promise<TurnTrace> {
  if (config.useMocks) {
    return Promise.resolve({ turn: { status: 'done', outcome: 'done', model: 'gpt-5-mini', createdAt: '2026-11-30T16:01:40Z', finishedAt: '2026-11-30T16:02:20Z', error: null }, trace: { modelReported: 'gpt-5-mini', tokensIn: 11200, tokensOut: 1240, calls: new Array(16).fill(null) } });
  }
  return apiFetch(`/api/node/turns/${encodeURIComponent(turnId)}/trace`, { schema: TraceSchema });
}

/** The trace in one line: "Done · gpt-5-mini · 40 s · 16 tool calls · 12.4k tokens". */
export function traceSummary(view: TurnTrace): string {
  const parts: string[] = [];
  const outcome = view.turn.outcome ?? view.turn.status;
  parts.push(outcome.replace(/[_-]+/g, ' ').replace(/^./, (first) => first.toUpperCase()));
  const model = view.trace?.modelReported ?? view.turn.model;
  if (model) parts.push(model);
  if (view.turn.finishedAt) {
    const seconds = Math.max(0, Math.round((Date.parse(view.turn.finishedAt) - Date.parse(view.turn.createdAt)) / 1000));
    if (Number.isFinite(seconds)) parts.push(seconds < 90 ? `${seconds} s` : `${Math.round(seconds / 60)} min`);
  }
  const calls = view.trace?.calls?.length ?? 0;
  if (calls) parts.push(`${calls} tool ${calls === 1 ? 'call' : 'calls'}`);
  const tokens = (view.trace?.tokensIn ?? 0) + (view.trace?.tokensOut ?? 0);
  if (tokens) parts.push(`${tokens < 1000 ? tokens : `${(tokens / 1000).toFixed(1).replace(/\.0$/, '')}k`} tokens`);
  if (view.turn.error) parts.push(view.turn.error);
  return parts.join(' · ');
}

// ── Mock mode: a reply that streams ─────────────────────────────────────────

function nextSeq(client: QueryClient, roomId: string): number {
  const page = client.getQueryData<MessagePage>(nodeKeys.messages(roomId));
  return Math.max(0, ...(page?.messages.filter((row) => !row.local).map((row) => row.seq) ?? [])) + 1;
}

/** Mock send: the message lands, then the room's node streams an answer word by word, as `node.frame` would. */
async function mockSend(client: QueryClient, roomId: string, input: SendInput): Promise<NodeMessage> {
  await new Promise((resolve) => setTimeout(resolve, 350));
  const data: Record<string, unknown> = {};
  if (input.replyTo) data.replyTo = input.replyTo;
  if (input.files?.length) data.files = input.files;
  const sent: NodeMessage = {
    id: `mock-${input.clientId}`,
    roomId,
    seq: nextSeq(client, roomId),
    authorKind: 'human',
    authorAccountId: 'me',
    authorNodeId: null,
    kind: 'text',
    body: input.body,
    data,
    private: false,
    clientId: input.clientId,
    createdAt: new Date().toISOString(),
  };
  const reply = mockReplyFor(roomId, input.body);
  if (reply) void streamMockReply(client, roomId, reply);
  return sent;
}

async function streamMockReply(client: QueryClient, roomId: string, reply: { nodeId: string; text: string; tools: { name: string; summary: string }[] }) {
  const turnId = `mock-turn-${Date.now()}`;
  const frame = (payload: object) => applyNodeStreamEvent(client, 'node.frame', { roomId, nodeId: reply.nodeId, turnId, frame: payload });
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  await wait(300);
  // The node starts working before its first words, as `node.status` says on the server.
  applyNodeStreamEvent(client, 'node.status', { roomId, nodeId: reply.nodeId, state: 'thinking' });
  await wait(1800);
  for (const [index, tool] of reply.tools.entries()) {
    frame({ type: 'tool', call: { id: `${turnId}-t${index}`, name: tool.name, state: 'ok', summary: tool.summary } });
    await wait(450);
  }
  const words = reply.text.split(/(?<=\s)/);
  for (const word of words) {
    frame({ type: 'delta', text: word });
    await wait(45);
  }
  await wait(400);
  applyNodeStreamEvent(client, 'node.status', { roomId, nodeId: reply.nodeId, state: 'idle' });
  const final: NodeMessage = {
    id: `mock-reply-${turnId}`,
    roomId,
    seq: nextSeq(client, roomId),
    authorKind: 'node',
    authorAccountId: 'me',
    authorNodeId: reply.nodeId,
    kind: 'text',
    body: reply.text,
    data: { turnId, tools: reply.tools.map((tool, index) => ({ id: `${turnId}-t${index}`, name: tool.name, state: 'ok', summary: tool.summary })) },
    private: false,
    clientId: null,
    createdAt: new Date().toISOString(),
  };
  applyNodeStreamEvent(client, 'node.message', final);
}

async function mockStop(client: QueryClient, roomId: string) {
  await new Promise((resolve) => setTimeout(resolve, 250));
  const line: NodeMessage = {
    id: `mock-stop-${Date.now()}`,
    roomId,
    seq: nextSeq(client, roomId),
    authorKind: 'system',
    authorAccountId: 'me',
    authorNodeId: null,
    kind: 'status',
    body: 'Stopped 1 reply. What was already done stays.',
    data: {},
    private: true,
    clientId: null,
    createdAt: new Date().toISOString(),
  };
  applyNodeStreamEvent(client, 'node.message', line);
  return { stopped: 1, line: line.body };
}
