import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { z } from 'zod';

import { apiFetch, ApiError } from '../client';
import { config } from '../config';
import { withMockAnswers } from './approvals-mock';
import { nodeKeys, type Bootstrap } from './bootstrap';
import {
  applyNodeStreamEvent,
  endPendingTurn,
  PENDING_MS,
  pruneDrafts,
  pruneStatuses,
  readsNextKey,
  readsNextOf,
  settleDrafts,
  settlePendingTurns,
  startPendingTurn,
  statusList,
  stopRoomWork,
  ENDED_DRAFT_MS,
  type NodeLiveMessage,
  type NodeLiveStatus,
  type ReadsNext,
} from './frames';
import {
  appendLocal,
  mergeLatestPage,
  oldestSeq,
  optimisticMessage,
  PAGE_SIZE,
  prependOlder,
  removeLocal,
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
      // A reply that came while the stream was down ends the working line it answers.
      settlePendingTurns(client, roomId, fetched);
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
  // Rows nothing renewed for a while go (`usePendingTurns` ends pending turns on time, wherever you are).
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

/** When a pending turn has had no sign from the server, the room is read again (Ensemble Node's 12, 40 and 90 s). */
export const CATCH_UP_MS = [12_000, 40_000, 90_000] as const;

const isLiveKey = (key: readonly unknown[]) => key[0] === nodeKeys.all[0] && key[1] === 'live';

/**
 * Pending turns, wherever you are in the app (mounted once, at the root): while a message I sent waits for any
 * sign of its node, its room's messages are read again at 12, 40 and 90 s (a reply or an error the stream never
 * brought shows, and settles the turn), and the turn ends at its own time even when its chat is closed, so the
 * Chats row does not say "Working…" for nothing.
 */
export function usePendingTurns() {
  const client = useQueryClient();
  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const prune = (roomId: string) => {
      const key = nodeKeys.live(roomId);
      const current = statusList(client.getQueryData(key));
      const next = pruneStatuses(current, Date.now());
      if (next !== current) client.setQueryData(key, next);
    };
    const reread = (roomId: string) => {
      if (!config.useMocks) void client.refetchQueries({ queryKey: nodeKeys.messages(roomId), type: 'all' });
    };
    const schedule = () => {
      const now = Date.now();
      const wanted = new Set<string>();
      for (const query of client.getQueryCache().findAll({ queryKey: nodeKeys.liveAll() })) {
        const roomId = query.queryKey[2];
        if (typeof roomId !== 'string') continue;
        for (const row of statusList(query.state.data)) {
          if (!row.pending) continue;
          const since = row.since ?? row.at;
          const marks: [string, number, () => void][] = [
            ...CATCH_UP_MS.map((after): [string, number, () => void] => [`read${after}`, since + after, () => reread(roomId)]),
            ['end', row.expires ?? since + PENDING_MS, () => prune(roomId)],
          ];
          for (const [name, at, run] of marks) {
            const id = `${roomId}:${row.pending}:${name}`;
            // One already waiting stays, even when it is due as this runs (another status changed meanwhile).
            if (timers.has(id)) {
              wanted.add(id);
              continue;
            }
            // A re-read whose time passed while nothing watched is skipped; an end that passed runs now.
            if (name !== 'end' && at < now) continue;
            wanted.add(id);
            timers.set(
              id,
              setTimeout(() => {
                timers.delete(id);
                run();
              }, Math.max(0, at - now) + 20),
            );
          }
        }
      }
      for (const [id, timer] of timers) {
        if (wanted.has(id)) continue;
        clearTimeout(timer);
        timers.delete(id);
      }
    };
    schedule();
    const unsubscribe = client.getQueryCache().subscribe((event) => {
      if (isLiveKey(event.query.queryKey)) queueMicrotask(schedule);
    });
    return () => {
      unsubscribe();
      for (const timer of timers.values()) clearTimeout(timer);
    };
  }, [client]);
}

/** Messages sent here while their node worked, by client id: "{Name} reads this next" under each. */
export function useReadsNext(roomId: string): ReadsNext {
  const client = useQueryClient();
  const key = readsNextKey(roomId);
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => readsNextOf(client.getQueryData(key)),
    initialData: () => readsNextOf(client.getQueryData(key)),
    staleTime: Infinity,
    gcTime: 10 * 60_000,
  });
  return data ?? EMPTY_READS;
}

const EMPTY_READS: ReadsNext = {};

/** Rooms where a node works now (a pending turn, a thinking status, a reply being written): "Working…" in the chats list. */
export function useBusyRooms(): ReadonlySet<string> {
  const client = useQueryClient();
  // Only the live and drafts caches matter, and a cache event can fire while another screen renders (a query
  // made in its render): the list hears of it just after.
  const subscribe = useCallback(
    (onChange: () => void) =>
      client.getQueryCache().subscribe((event) => {
        const kind = event.query.queryKey[1];
        if (event.query.queryKey[0] === nodeKeys.all[0] && (kind === 'live' || kind === 'drafts')) queueMicrotask(onChange);
      }),
    [client],
  );
  const snapshot = useCallback(() => busyRoomIds(client).join(' '), [client]);
  const joined = useSyncExternalStore(subscribe, snapshot, snapshot);
  return useMemo(() => new Set(joined ? joined.split(' ') : []), [joined]);
}

function busyRoomIds(client: QueryClient): string[] {
  const busy = new Set<string>();
  const now = Date.now();
  for (const query of client.getQueryCache().findAll({ queryKey: nodeKeys.liveAll() })) {
    const roomId = query.queryKey[2];
    // A pending turn past its time is not work, even before it is pruned.
    if (typeof roomId === 'string' && pruneStatuses(statusList(query.state.data), now).some((row) => row.state === 'thinking')) busy.add(roomId);
  }
  for (const query of client.getQueryCache().findAll({ queryKey: [...nodeKeys.all, 'drafts'] })) {
    const roomId = query.queryKey[2];
    const drafts = query.state.data;
    if (typeof roomId === 'string' && Array.isArray(drafts) && drafts.some((draft: NodeLiveMessage) => draft?.pending && draft.endedAt === undefined)) busy.add(roomId);
  }
  return [...busy].sort();
}

const EMPTY_STATUSES: readonly NodeLiveStatus[] = [];

// ── Sending ──────────────────────────────────────────────────────────────────

/** Sends on their way, by room. Stop waits for them, so it reaches the server after the message it is meant to stop. */
const inFlight = new Map<string, Set<Promise<unknown>>>();

function trackSend<T>(roomId: string, work: Promise<T>): Promise<T> {
  const set = inFlight.get(roomId) ?? new Set<Promise<unknown>>();
  inFlight.set(roomId, set);
  set.add(work);
  const done = () => {
    set.delete(work);
    if (!set.size) inFlight.delete(roomId);
  };
  work.then(done, done);
  return work;
}

/** How long Stop waits for sends on their way, at most; then it goes anyway. */
export const STOP_WAITS_MS = 10_000;

/** Resolves once every send in this room has been answered (or failed), or after `limit`. */
export function sendsSettled(roomId: string, limit = STOP_WAITS_MS): Promise<void> {
  const set = inFlight.get(roomId);
  if (!set?.size) return Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, limit);
  });
  return Promise.race([Promise.allSettled([...set]).then(() => undefined), late]).finally(() => clearTimeout(timer));
}

/** `expect`: the node that will answer (`replyExpectedFrom`); its working line shows at once. Never sent to the server. */
type SendVariables = SendInput & { meId: string; expect?: string | null };

/**
 * Sends a message at once with a `clientId`: it shows straight away, the
 * server's copy replaces it (by the response or the live event, whichever
 * comes first), and a failure keeps it with Retry.
 */
export function useSendMessage(roomId: string) {
  const client = useQueryClient();
  const key = nodeKeys.messages(roomId);
  return useMutation({
    mutationFn: ({ meId: _me, expect: _expect, ...input }: SendVariables): Promise<NodeMessage> => {
      if (config.useMocks) return trackSend(roomId, mockSend(client, roomId, input));
      const body: Record<string, unknown> = { body: input.body, clientId: input.clientId };
      if (input.replyTo) body.replyToId = input.replyTo.id;
      if (input.files?.length) body.files = input.files.map((file) => file.id);
      return trackSend(
        roomId,
        apiFetch(`/api/node/rooms/${encodeURIComponent(roomId)}/messages`, { method: 'POST', body, schema: SentSchema }).then((sent) => sent.message),
      );
    },
    onMutate: async ({ meId, expect, ...input }) => {
      // On screen at once: the bubble, and the working line of the node that answers (DESIGN_SPEC §4.2).
      client.setQueryData<MessagePage>(key, (page) => appendLocal(page, optimisticMessage(roomId, meId, input)));
      if (expect) startPendingTurn(client, roomId, expect, input.clientId);
      // A refetch already running would land without this message; the first load is left to finish, and keeps it.
      if (client.getQueryData(key)) {
        await client.cancelQueries({ queryKey: key });
        client.setQueryData<MessagePage>(key, (page) => appendLocal(page, optimisticMessage(roomId, meId, input)));
      }
    },
    onSuccess: (message) => {
      client.setQueryData<MessagePage>(key, (page) => upsertMessage(page, message) ?? page);
    },
    onError: (error, { clientId }) => {
      client.setQueryData<MessagePage>(key, (page) => setLocalState(page, clientId, { sending: false, failed: sendError(error) }));
      endPendingTurn(client, roomId, clientId);
    },
    onSettled: () => client.invalidateQueries({ queryKey: nodeKeys.bootstrap() }),
  });
}

function sendError(error: unknown): string {
  if (error instanceof ApiError && error.status === 403 && /verif/i.test(error.message)) return 'Verify your email to talk to nodes.';
  if (error instanceof ApiError) return error.message;
  return 'Not sent. Check the connection.';
}

/** Drops a message this phone could not send (Edit puts its words back in the composer). */
export function useDiscardLocal(roomId: string) {
  const client = useQueryClient();
  return useCallback((clientId: string) => client.setQueryData<MessagePage>(nodeKeys.messages(roomId), (page) => removeLocal(page, clientId)), [client, roomId]);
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
    mutationFn: async () => {
      // A message still on its way would reach the server after a Stop sent now, and its node would run: Stop waits for it.
      await sendsSettled(roomId);
      return config.useMocks ? mockStop(client, roomId) : apiFetch(`/api/node/rooms/${encodeURIComponent(roomId)}/stop`, { method: 'POST', body: {}, schema: StopSchema });
    },
    // Stop is at once on screen: the working lines go and the replies being written stop where they are.
    onMutate: () => {
      const before = { live: client.getQueryData(nodeKeys.live(roomId)), drafts: client.getQueryData(nodeKeys.drafts(roomId)), next: client.getQueryData(readsNextKey(roomId)) };
      stopRoomWork(client, roomId);
      client.setQueryData<readonly NodeLiveMessage[]>(nodeKeys.drafts(roomId), (drafts) => (drafts ?? []).map((draft) => ({ ...draft, endedAt: draft.endedAt ?? Date.now() })));
      return before;
    },
    // Refused: the screen shows the work again, as it was.
    onError: (_error, _input, before) => {
      if (!before) return;
      client.setQueryData(nodeKeys.live(roomId), before.live ?? []);
      client.setQueryData(nodeKeys.drafts(roomId), before.drafts ?? []);
      client.setQueryData(readsNextKey(roomId), before.next ?? {});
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

/**
 * Mock send: the message lands, then the room's node streams an answer word by word, as `node.frame` would.
 * A message that starts with "fail" is refused, to show Not sent in the preview.
 */
async function mockSend(client: QueryClient, roomId: string, input: SendInput): Promise<NodeMessage> {
  await new Promise((resolve) => setTimeout(resolve, 350));
  if (/^fail\b/i.test(input.body)) throw new Error('Not sent. Check the connection.');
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

/** Mock mode: each room's Stop count, so a reply streaming in a room stops when it is stopped, as on the server. */
const mockStops = new Map<string, number>();

async function streamMockReply(client: QueryClient, roomId: string, reply: { nodeId: string; text: string; tools: { name: string; summary: string }[] }) {
  const turnId = `mock-turn-${Date.now()}`;
  const stops = mockStops.get(roomId) ?? 0;
  const stopped = () => (mockStops.get(roomId) ?? 0) !== stops;
  const frame = (payload: object) => !stopped() && applyNodeStreamEvent(client, 'node.frame', { roomId, nodeId: reply.nodeId, turnId, frame: payload });
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  await wait(300);
  if (stopped()) return;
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
  if (stopped()) return;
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
  mockStops.set(roomId, (mockStops.get(roomId) ?? 0) + 1);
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
