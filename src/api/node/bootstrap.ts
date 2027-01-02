import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { NodeMessageSchema } from './messages-schema';
import { mockBootstrap } from '@/mocks/node';
import { mockActivityNow } from './approvals-mock';
import { mockNodeStore } from './nodes-mock';

/**
 * Ensemble Node start-up data: me, nodes, rooms (direct chats and crews),
 * templates, models and limits, in one call.
 * Server: `GET /api/node/bootstrap` in `apps/hub-api/src/node/routes.ts`.
 * Web mirror of the response types: `apps/node-web/lib/types.ts` in
 * ensemblework/ensemble-node. Copy the fields you need from there.
 *
 * Rooms come as `roomView` + `roomList` build them: members (my nodes in
 * full, other people's nodes by their public face), unread, the last
 * message and pins. Node chats reads those; Node create reads nodes, rooms
 * and templates.
 */

export const NodeAgentSchema = z
  .object({
    id: z.string(),
    slug: z.string(),
    name: z.string(),
    role: z.string().nullish(),
    avatar: z.unknown(),
    status: z.string().nullish(),
  })
  .loose();
export type NodeAgent = z.infer<typeof NodeAgentSchema>;

const NodeMemberSchema = z
  .object({
    id: z.string(),
    kind: z.literal('node'),
    handle: z.string(),
    lead: z.boolean().optional(),
    node: NodeAgentSchema,
  })
  .loose();

const PersonMemberSchema = z
  .object({
    id: z.string(),
    kind: z.literal('person'),
    handle: z.string(),
    name: z.string().optional(),
    me: z.boolean().optional(),
  })
  .loose();

export const RoomMemberSchema = z.discriminatedUnion('kind', [NodeMemberSchema, PersonMemberSchema]);
export type RoomMember = z.infer<typeof RoomMemberSchema>;
export type NodeRoomMember = z.infer<typeof NodeMemberSchema>;

export const NodeRoomSchema = z
  .object({
    id: z.string(),
    kind: z.enum(['dm', 'crew', 'room', 'task']),
    title: z.string().nullable(),
    lastSeq: z.number().optional().default(0),
    lastMessageAt: z.string().nullable().optional().default(null),
    leadNodeIds: z.array(z.string()).optional().default([]),
    pinned: z.array(z.string()).optional().default([]),
    members: z.array(RoomMemberSchema).optional().default([]),
    unread: z.number().optional().default(0),
    last: NodeMessageSchema.nullable().optional().default(null),
  })
  .loose();
export type NodeRoom = z.infer<typeof NodeRoomSchema>;

/**
 * One of the owner's Roles in Ensemble (Skills › Roles): the one set nodes, crews and Ensemble's teams share.
 * A node's role is one of them; a name that is not one yet becomes a new role there when the node is saved.
 */
export const NodeRoleSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    summary: z.string().catch(''),
    leads: z.boolean().optional(),
  })
  .loose();
export type NodeRole = z.infer<typeof NodeRoleSchema>;

export const BootstrapSchema = z
  .object({
    me: z.object({ id: z.string(), name: z.string().nullable(), email: z.string(), verified: z.boolean() }).loose(),
    nodes: z.array(NodeAgentSchema),
    rooms: z.array(NodeRoomSchema),
    /** `reactions`: the eight emoji the server takes (`REACTIONS` in node/routes.ts). */
    limits: z.object({ reactions: z.array(z.string()).optional() }).loose().optional(),
    /** The owner's Roles (`nodeRoleOptions` in node/node-roles.ts); missing from a server before ensemble #668. */
    roles: z.array(NodeRoleSchema).optional().catch(undefined),
  })
  .loose();
export type Bootstrap = z.infer<typeof BootstrapSchema>;

export const nodeKeys = {
  all: ['node'] as const,
  bootstrap: () => [...nodeKeys.all, 'bootstrap'] as const,
  /** What waits for me in each room (approval cards, runs waiting on me). */
  activity: () => [...nodeKeys.all, 'activity'] as const,
  messages: (roomId: string) => [...nodeKeys.all, 'messages', roomId] as const,
  /** Replies still streaming in a room (`node.frame`), apart from the messages so a refetch cannot drop them. */
  drafts: (roomId: string) => [...nodeKeys.all, 'drafts', roomId] as const,
  /** What each node is doing in a room (`node.status`): thinking, or waiting for an answer on a card. Kept on the phone only. */
  liveAll: () => [...nodeKeys.all, 'live'] as const,
  live: (roomId: string) => [...nodeKeys.liveAll(), roomId] as const,
  pinsAll: () => [...nodeKeys.all, 'pins'] as const,
  pins: (roomId: string) => [...nodeKeys.pinsAll(), roomId] as const,
  search: (query: string, author: string) => [...nodeKeys.all, 'search', author, query] as const,
};

export function useNodeBootstrap() {
  return useQuery({
    queryKey: nodeKeys.bootstrap(),
    // Mock mode: the fixture with what Create and the profiles changed (`nodes-mock.ts`).
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockNodeStore.withChanges(mockBootstrap)) : apiFetch('/api/node/bootstrap', { schema: BootstrapSchema, signal })),
  });
}

/** The server's reactions, in its order. */
export const DEFAULT_REACTIONS = ['👍', '❤️', '😂', '🎉', '👀', '✅', '🙏', '🔥'] as const;

// ── What waits for me ────────────────────────────────────────────────────────

const WaitingCardSchema = z.object({ id: z.string(), roomId: z.string(), createdAt: z.string(), data: z.unknown().optional() }).loose();
const WaitingRunSchema = z.object({ roomId: z.string().nullable().optional(), status: z.string(), messageId: z.string().nullable().optional(), jobId: z.string().nullable().optional() }).loose();
export const ActivitySchema = z.object({ approvals: z.array(WaitingCardSchema), runs: z.array(WaitingRunSchema) }).loose();
export type NodeActivity = z.infer<typeof ActivitySchema>;

/**
 * How many things wait for me in each room: approval cards, and runs waiting
 * on my answer that no card already asks about (the web's `waitingRooms`).
 */
export function waitingRooms(activity: Pick<NodeActivity, 'approvals' | 'runs'> | undefined): Map<string, number> {
  const waiting = new Map<string, number>();
  if (!activity) return waiting;
  const add = (roomId: string | null | undefined) => {
    if (roomId) waiting.set(roomId, (waiting.get(roomId) ?? 0) + 1);
  };
  const asking = new Set<string>();
  for (const card of activity.approvals) {
    add(card.roomId);
    const data = card.data as { type?: unknown; jobId?: unknown } | undefined;
    if (data?.type === 'run_decision' && typeof data.jobId === 'string') asking.add(data.jobId);
  }
  for (const run of activity.runs) {
    if (run.status === 'waiting_approval' && !(run.jobId && asking.has(run.jobId))) add(run.roomId);
  }
  return waiting;
}

/**
 * Rooms where something waits for me: the amber "Needs you" on Chats rows
 * and the Node tab's dot. Server: `GET /api/node/activity`. Refreshed by
 * `node.needs` and Node messages, and polled every minute.
 */
/** The activity feed itself (the same query as `useNodeWaiting`): what waits on me, for a chat's questions strip. */
export function useNodeActivity() {
  return useQuery({
    queryKey: nodeKeys.activity(),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockActivityNow()) : apiFetch('/api/node/activity', { schema: ActivitySchema, signal })),
    refetchInterval: 60_000,
  });
}

export function useNodeWaiting() {
  return useQuery({
    queryKey: nodeKeys.activity(),
    // Mock mode: the fixture without the cards answered in a chat (`approvals-mock.ts`).
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockActivityNow()) : apiFetch('/api/node/activity', { schema: ActivitySchema, signal })),
    select: waitingRooms,
    // Live events refresh it; the poll only catches what they missed (the endpoint also lists runs and turns).
    refetchInterval: 60_000,
  });
}

/** A face to draw from a stored avatar, whatever the server sent. */
export function faceOf(avatar: unknown): { shape?: string; color?: string; eyes?: string } {
  if (!avatar || typeof avatar !== 'object') return {};
  const raw = avatar as Record<string, unknown>;
  const pick = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string) : undefined);
  return { shape: pick('shape'), color: pick('color'), eyes: pick('eyes') };
}
