import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { nodeKeys, useNodeBootstrap, type Bootstrap } from './bootstrap';
import { readLook } from './nodes-look';
import { mockNodeStore } from './nodes-mock';

/**
 * Nodes for Create and the profiles: the parts of `GET /api/node/bootstrap`
 * they read (nodes, crews with members, templates, models, limits), the full
 * model list, routines, and making, changing and deleting a node.
 * Server: `apps/hub-api/src/node/routes.ts` (bootstrap, `/api/node/nodes`
 * including a node's thinking level, `effort`,
 * `/api/node/models`) and `routine-routes.ts` (`/api/node/routines`).
 *
 * The bootstrap query itself belongs to Node chats (`useNodeBootstrap`); this
 * module reads the same cache with its own schema, so a field Node chats does
 * not need is still checked here. Mock mode reads `src/mocks/node-create.ts`
 * through `nodes-mock.ts`, where actions change the fixture in memory.
 */

const LookSchema = z.unknown().transform(readLook);

export const NodeSchema = z
  .object({
    id: z.string(),
    slug: z.string(),
    name: z.string(),
    role: z.string().nullish(),
    avatar: LookSchema,
    charter: z.string().nullish(),
    provider: z.string().nullish(),
    model: z.string().nullish(),
    status: z.string().nullish(),
    templateId: z.string().nullish(),
    /** Thinking level: low, medium or high (the server's default is low). Read as a string so an older value does not fail the bootstrap. */
    effort: z.string().nullish(),
  })
  .loose();
export type NodeInfo = z.infer<typeof NodeSchema>;

/** The thinking levels a node takes (`PATCH /api/node/nodes/:id` `effort`). */
export const THINKING_LEVELS = ['low', 'medium', 'high'] as const;
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];

/** A node's thinking level; none, or one the app does not know, reads as the server's default (low). */
export function thinkingOf(node: Pick<NodeInfo, 'effort'>): ThinkingLevel {
  return (THINKING_LEVELS as readonly string[]).includes(node.effort ?? '') ? (node.effort as ThinkingLevel) : 'low';
}

const NodeMemberSchema = z
  .object({ id: z.string(), kind: z.literal('node'), handle: z.string(), lead: z.boolean().optional(), node: NodeSchema })
  .loose();
const PersonMemberSchema = z
  .object({ id: z.string(), kind: z.literal('person'), handle: z.string(), name: z.string().optional(), me: z.boolean().optional() })
  .loose();
const MemberSchema = z.discriminatedUnion('kind', [NodeMemberSchema, PersonMemberSchema]);
export type RoomMember = z.infer<typeof MemberSchema>;
export type NodeMember = z.infer<typeof NodeMemberSchema>;

/** Members of a kind this app does not know yet are left out, not an error. */
const MembersSchema = z
  .array(z.unknown())
  .default([])
  .transform((rows) =>
    rows.flatMap((row) => {
      const parsed = MemberSchema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    }),
  );

export const GROUP_MODES = ['coordinated', 'independent'] as const;
export type GroupMode = (typeof GROUP_MODES)[number];

export const RoomSchema = z
  .object({
    id: z.string(),
    kind: z.string(),
    title: z.string().nullable(),
    createdBy: z.string().optional(),
    leadNodeIds: z.array(z.string()).default([]),
    mode: z.enum(GROUP_MODES).optional(),
    members: MembersSchema,
  })
  .loose();
export type NodeRoomInfo = z.infer<typeof RoomSchema>;

export const NodeTemplateSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    slug: z.string(),
    role: z.string(),
    summary: z.string().optional(),
    avatar: LookSchema,
    charter: z.string().default(''),
    hidden: z.boolean().optional(),
  })
  .loose();
export type NodeTemplate = z.infer<typeof NodeTemplateSchema>;

export const CrewTemplateSchema = z
  .object({ id: z.string(), title: z.string(), summary: z.string().optional(), nodes: z.array(z.string()), lead: z.string() })
  .loose();
export type CrewTemplate = z.infer<typeof CrewTemplateSchema>;

export const ModelOptionSchema = z
  .object({
    provider: z.string(),
    model: z.string(),
    label: z.string(),
    group: z.string(),
    default: z.boolean().optional(),
    computer: z.string().optional(),
  })
  .loose();
export type ModelOption = z.infer<typeof ModelOptionSchema>;

export const ModelsSchema = z
  .object({ default: z.string().nullish(), options: z.array(ModelOptionSchema).default([]) })
  .loose();
export type NodeModels = z.infer<typeof ModelsSchema>;

/** What Create and the profiles read from the bootstrap. */
export const NodeDirectorySchema = z
  .object({
    me: z.object({ id: z.string() }).loose(),
    nodes: z.array(NodeSchema),
    rooms: z.array(RoomSchema),
    models: ModelsSchema.optional(),
    limits: z.object({ crewNodes: z.number() }).loose().optional(),
    templates: z
      .object({ nodes: z.array(NodeTemplateSchema).default([]), crews: z.array(CrewTemplateSchema).default([]) })
      .loose()
      .optional(),
  })
  .loose();
export type NodeDirectory = z.infer<typeof NodeDirectorySchema>;

export const RoutineSchema = z
  .object({ id: z.string(), title: z.string().nullish(), nodeId: z.string().nullish(), roomId: z.string().nullish(), status: z.string().nullish() })
  .loose();
export type NodeRoutine = z.infer<typeof RoutineSchema>;
const RoutinesSchema = z.object({ routines: z.array(RoutineSchema) }).loose();

/** Most nodes one account may have (`MAX_NODES` in the server's node store). */
export const MAX_NODES = 24;
/** Most nodes one crew may hold, when the bootstrap does not say. */
export const DEFAULT_CREW_NODES = 24;

export const nodeCreateKeys = {
  all: ['node-create'] as const,
  models: () => [...nodeCreateKeys.all, 'models'] as const,
  routines: () => [...nodeCreateKeys.all, 'routines'] as const,
  /** Mock mode only: the fixture store stands in for the bootstrap. */
  mockDirectory: () => [...nodeCreateKeys.all, 'mock-directory'] as const,
};

export type DirectoryResult = {
  data: NodeDirectory | undefined;
  isPending: boolean;
  isError: boolean;
  refetch: () => unknown;
};

function useLiveDirectory(): DirectoryResult {
  const query = useNodeBootstrap();
  const parsed = useMemo(() => (query.data ? NodeDirectorySchema.safeParse(query.data) : null), [query.data]);
  useEffect(() => {
    if (__DEV__ && parsed && !parsed.success) console.warn('Node bootstrap did not match the Create schema', parsed.error.issues);
  }, [parsed]);
  return {
    data: parsed?.success ? parsed.data : undefined,
    isPending: query.isPending,
    isError: query.isError || parsed?.success === false,
    refetch: query.refetch,
  };
}

function useMockDirectory(): DirectoryResult {
  const query = useQuery({ queryKey: nodeCreateKeys.mockDirectory(), queryFn: () => Promise.resolve(mockNodeStore.directory()) });
  return { data: query.data, isPending: query.isPending, isError: query.isError, refetch: query.refetch };
}

/** Nodes, crews, templates and models, from the bootstrap (or the fixtures in mock mode). */
export const useNodeDirectory: () => DirectoryResult = config.useMocks ? useMockDirectory : useLiveDirectory;

/** Every model a node can use: included ones (credits), the account's own keys, AI plans on paired computers. */
export function useNodeModels() {
  return useQuery({
    queryKey: nodeCreateKeys.models(),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockNodeStore.models()) : apiFetch('/api/node/models', { schema: ModelsSchema, signal })),
    staleTime: 5 * 60_000,
  });
}

/** The person's Node routines (each names its node and, for a crew, its room). */
export function useNodeRoutines() {
  return useQuery({
    queryKey: nodeCreateKeys.routines(),
    queryFn: async ({ signal }) =>
      config.useMocks ? mockNodeStore.routines() : (await apiFetch('/api/node/routines', { schema: RoutinesSchema, signal })).routines,
  });
}

// ── changes ──────────────────────────────────────────────────────────────────

export type NewNodeInput = {
  templateId?: string;
  name: string;
  slug: string;
  role: string;
  charter: string;
  avatar: { shape: string; color: string; eyes: string };
  provider?: string | null;
  model?: string | null;
};

export type NodeChanges = Partial<Pick<NewNodeInput, 'name' | 'slug' | 'role' | 'charter' | 'avatar'>> & { provider?: string | null; model?: string | null; effort?: ThinkingLevel };

const CreatedNodeSchema = z.object({ node: NodeSchema, room: z.object({ id: z.string() }).loose() }).loose();
const UpdatedNodeSchema = z.object({ node: NodeSchema }).loose();

/** After a change: refetch the bootstrap (or the mock store), which every Node screen reads. */
export function refreshDirectory(client: QueryClient) {
  // Mock mode: the chats read the same store through the bootstrap (`mockNodeStore.withChanges`).
  if (config.useMocks) return Promise.all([client.invalidateQueries({ queryKey: nodeCreateKeys.mockDirectory() }), client.invalidateQueries({ queryKey: nodeKeys.bootstrap() })]);
  return client.invalidateQueries({ queryKey: nodeKeys.bootstrap() });
}

/** Put a changed node into the cached bootstrap at once, so the profile shows it before the refetch. */
function patchCachedNode(client: QueryClient, node: NodeInfo) {
  client.setQueryData<Bootstrap>(nodeKeys.bootstrap(), (old) =>
    old ? { ...old, nodes: old.nodes.map((row) => (row.id === node.id ? { ...row, ...node } : row)) } : old,
  );
}

/**
 * Makes a node and its direct chat. Resolves to the node and the chat's room
 * id. `refresh: false` skips the bootstrap refetch (Create crew makes several
 * nodes, then refreshes once).
 */
export function useCreateNode({ refresh = true }: { refresh?: boolean } = {}) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewNodeInput) => {
      // A model goes with its provider; without one the node uses the default model.
      const { provider, model, ...rest } = input;
      const body = model ? { ...rest, provider: provider ?? null, model } : rest;
      if (config.useMocks) return mockNodeStore.createNode(body);
      const made = await apiFetch('/api/node/nodes', { method: 'POST', body, schema: CreatedNodeSchema });
      return { node: made.node, roomId: made.room.id };
    },
    onSettled: () => (refresh ? refreshDirectory(client) : undefined),
  });
}

export function useUpdateNode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, changes }: { id: string; changes: NodeChanges }) => {
      if (config.useMocks) return mockNodeStore.updateNode(id, changes);
      return (await apiFetch(`/api/node/nodes/${id}`, { method: 'PATCH', body: changes, schema: UpdatedNodeSchema })).node;
    },
    onSuccess: (node) => {
      if (!config.useMocks) patchCachedNode(client, node);
    },
    onSettled: () => refreshDirectory(client),
  });
}

/** Deletes a node, its helpers and its direct chat. */
export function useDeleteNode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (config.useMocks) return mockNodeStore.deleteNode(id);
      await apiFetch(`/api/node/nodes/${id}`, { method: 'DELETE' });
    },
    onSettled: () => Promise.all([refreshDirectory(client), client.invalidateQueries({ queryKey: nodeCreateKeys.routines() })]),
  });
}
