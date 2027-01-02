import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { NodeRoleSchema, nodeKeys, useNodeBootstrap, type Bootstrap } from './bootstrap';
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
    /** What it may do on its own (the web's Permissions). A value the app does not know reads as unset. */
    autonomy: z.unknown().transform(readAutonomy).optional(),
    /** The run profile its agent sessions use, when a message names none (null: the default profile). */
    runProfileId: z.string().nullish(),
  })
  .loose();
export type NodeInfo = z.infer<typeof NodeSchema>;

/**
 * A node's permissions (`autonomy` on `PATCH /api/node/nodes/:id`), the same
 * fields the web's node settings change. Each is read on its own: one the app
 * does not know reads as unset, so the defaults below apply.
 */
export type Autonomy = {
  /** Rooms with other people: approve each post (ask, the default) or post on its own (auto). */
  sharedRooms?: 'ask' | 'auto';
  /** Read files in shared folders on a paired computer, read-only (off by default). */
  computerFiles?: boolean;
  /** Work on the owner's computer: start when asked (auto, the default) or wait for a card (ask). */
  computerWork?: 'auto' | 'ask';
  /** New nodes and crews: proposed on a card (ask, the default) or made at once (auto). */
  createNodes?: 'ask' | 'auto';
  /** Helpers working at once: 4 when unset, 0 is no limit. */
  helpers?: number;
  /** The agent permission mode (`permission-mode.ts`): ask, review or unattended. */
  permissionMode?: string;
};

const pick = <T extends string>(value: unknown, options: readonly T[]): T | undefined => (options.includes(value as T) ? (value as T) : undefined);

export function readAutonomy(value: unknown): Autonomy {
  const row = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const out: Autonomy = {};
  const sharedRooms = pick(row.sharedRooms, ['ask', 'auto'] as const);
  if (sharedRooms) out.sharedRooms = sharedRooms;
  if (typeof row.computerFiles === 'boolean') out.computerFiles = row.computerFiles;
  const computerWork = pick(row.computerWork, ['auto', 'ask'] as const);
  if (computerWork) out.computerWork = computerWork;
  const createNodes = pick(row.createNodes, ['ask', 'auto'] as const);
  if (createNodes) out.createNodes = createNodes;
  if (typeof row.helpers === 'number' && Number.isInteger(row.helpers) && row.helpers >= 0) out.helpers = row.helpers;
  if (typeof row.permissionMode === 'string') out.permissionMode = row.permissionMode;
  return out;
}

/** Helpers a node may have at once when its owner has not chosen (the server's default). */
export const DEFAULT_HELPERS = 4;

/** A node's permissions with the server's defaults filled in. */
export function permissionsOf(node: Pick<NodeInfo, 'autonomy'>) {
  const autonomy = node.autonomy ?? {};
  return {
    sharedRooms: autonomy.sharedRooms ?? 'ask',
    computerFiles: autonomy.computerFiles === true,
    computerWork: autonomy.computerWork ?? 'auto',
    createNodes: autonomy.createNodes ?? 'ask',
    helpers: autonomy.helpers ?? DEFAULT_HELPERS,
  } as const;
}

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
    limits: z.object({ crewNodes: z.number(), pins: z.number().optional() }).loose().optional(),
    /** The owner's Roles in Ensemble, which a node's Role field offers (ensemble #668). */
    roles: z.array(NodeRoleSchema).optional().catch(undefined),
    templates: z
      .object({ nodes: z.array(NodeTemplateSchema).default([]), crews: z.array(CrewTemplateSchema).default([]) })
      .loose()
      .optional(),
  })
  .loose();
export type NodeDirectory = z.infer<typeof NodeDirectorySchema>;

export const RoutineSchema = z
  .object({
    id: z.string(),
    title: z.string().nullish(),
    nodeId: z.string().nullish(),
    roomId: z.string().nullish(),
    /** active or paused (a paused routine runs only when run by hand). */
    status: z.string().nullish(),
    /** schedule, event or webhook. */
    trigger: z.string().nullish(),
    /** The server's words for when it runs: "Every day at 09:00". */
    when: z.string().nullish(),
    nextRunAt: z.string().nullish(),
    lastRunAt: z.string().nullish(),
  })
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

const RoutineReplySchema = z.object({ routine: RoutineSchema }).loose();

/**
 * A new routine as the phone makes one: it runs on a schedule in `timezone`
 * (the phone's, as the web sends the browser's) and reports where `roomId`
 * says (its node's chat when left out).
 */
export type NewRoutineInput = { title: string; nodeId: string; roomId?: string; instruction: string; cron: string; timezone?: string };

/** Make a routine (`POST /api/node/routines`). The server fills in the time zone from the person's settings. */
export function useCreateRoutine() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewRoutineInput) => {
      if (config.useMocks) return mockNodeStore.createRoutine(input);
      return (await apiFetch('/api/node/routines', { method: 'POST', body: { ...input, trigger: 'schedule' }, schema: RoutineReplySchema })).routine;
    },
    onSettled: () => client.invalidateQueries({ queryKey: nodeCreateKeys.routines() }),
  });
}

/**
 * One routine's actions: turn it on or off (`PATCH`, `status`), run it now
 * (`POST …/run`) and delete it. On and off shows at once and goes back if refused.
 */
export function useRoutineActions() {
  const client = useQueryClient();
  const settle = () => client.invalidateQueries({ queryKey: nodeCreateKeys.routines() });
  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'active' | 'paused' }) => {
      if (config.useMocks) return mockNodeStore.updateRoutine(id, { status });
      return (await apiFetch(`/api/node/routines/${id}`, { method: 'PATCH', body: { status }, schema: RoutineReplySchema })).routine;
    },
    onMutate: async ({ id, status }) => {
      await client.cancelQueries({ queryKey: nodeCreateKeys.routines() });
      const before = client.getQueryData<NodeRoutine[]>(nodeCreateKeys.routines())?.find((row) => row.id === id)?.status;
      client.setQueryData<NodeRoutine[]>(nodeCreateKeys.routines(), (old) => old?.map((row) => (row.id === id ? { ...row, status } : row)));
      return { before };
    },
    // Only this routine's status goes back; the rest of the list stays as it is now.
    onError: (_error, { id }, context) =>
      client.setQueryData<NodeRoutine[]>(nodeCreateKeys.routines(), (old) => old?.map((row) => (row.id === id ? { ...row, status: context?.before ?? row.status } : row))),
    onSettled: settle,
  });
  const runNow = useMutation({
    mutationFn: async (id: string) => {
      if (config.useMocks) return mockNodeStore.runRoutine(id);
      await apiFetch(`/api/node/routines/${id}/run`, { method: 'POST', body: {} });
    },
    onSettled: settle,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      if (config.useMocks) return mockNodeStore.deleteRoutine(id);
      await apiFetch(`/api/node/routines/${id}`, { method: 'DELETE' });
    },
    onSettled: settle,
  });
  return { setStatus, runNow, remove };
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

export type NodeChanges = Partial<Pick<NewNodeInput, 'name' | 'slug' | 'role' | 'charter' | 'avatar'>> & {
  provider?: string | null;
  model?: string | null;
  effort?: ThinkingLevel;
  /** Paused: it stops everything it is doing and waits until a message wakes it. */
  status?: 'active' | 'paused';
  /** Merged into what it has: send only the fields that change. */
  autonomy?: Autonomy;
};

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

const asRecord = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** A node with changes applied as the server applies them (a model goes with its provider; autonomy merges key by key). */
export function withChanges<T extends { autonomy?: unknown; provider?: string | null; model?: string | null }>(node: T, changes: NodeChanges): T {
  const { provider, model, autonomy, ...rest } = changes;
  return {
    ...node,
    ...rest,
    ...(model !== undefined ? { model, provider: model ? (provider ?? 'included') : null } : {}),
    ...(autonomy ? { autonomy: { ...asRecord(node.autonomy), ...autonomy } } : {}),
  };
}

/** The node fields a change sets (a model also sets its provider), without `autonomy`, whose keys are kept apart. */
function changedFields(changes: NodeChanges): string[] {
  const fields = Object.keys(changes).filter((key) => key !== 'autonomy');
  if ('model' in changes && !fields.includes('provider')) fields.push('provider');
  return fields;
}

type Before = { fields: Record<string, unknown>; autonomy: Record<string, unknown> | null };

/**
 * What a change will overwrite on a node: the value of each field it sets, and
 * of each autonomy key it sets (`undefined` when there was none).
 */
export function changeSnapshot(node: Record<string, unknown>, changes: NodeChanges): Before {
  const fields = Object.fromEntries(changedFields(changes).map((field) => [field, node[field]]));
  const autonomy = changes.autonomy ? Object.fromEntries(Object.keys(changes.autonomy).map((key) => [key, asRecord(node.autonomy)[key]])) : null;
  return { fields, autonomy };
}

/** Put back only what one failed change set, leaving every other field and autonomy key as it is now. */
export function undoChange<T extends Record<string, unknown>>(node: T, before: Before): T {
  const next: Record<string, unknown> = { ...node, ...before.fields };
  if (before.autonomy) {
    const autonomy = { ...asRecord(node.autonomy) };
    for (const [key, value] of Object.entries(before.autonomy)) {
      if (value === undefined) delete autonomy[key];
      else autonomy[key] = value;
    }
    next.autonomy = autonomy;
  }
  return next as T;
}

type NodeList = { nodes: ({ id: string; autonomy?: unknown; provider?: string | null; model?: string | null } & Record<string, unknown>)[] };

/**
 * Show a change before the server answers, in every cached list of nodes (the
 * bootstrap, and the mock directory). The undo puts back only the fields this
 * change set, so another setting saved meanwhile, and data fetched since, stay.
 */
async function showChanges(client: QueryClient, id: string, changes: NodeChanges) {
  const keys = [nodeKeys.bootstrap(), nodeCreateKeys.mockDirectory()];
  await Promise.all(keys.map((queryKey) => client.cancelQueries({ queryKey })));
  const undo: (() => void)[] = [];
  for (const queryKey of keys) {
    const node = client.getQueryData<NodeList>(queryKey)?.nodes.find((row) => row.id === id);
    if (!node) continue;
    const before = changeSnapshot(node, changes);
    client.setQueryData<NodeList>(queryKey, (old) => (old ? { ...old, nodes: old.nodes.map((row) => (row.id === id ? withChanges(row, changes) : row)) } : old));
    undo.push(() => client.setQueryData<NodeList>(queryKey, (old) => (old ? { ...old, nodes: old.nodes.map((row) => (row.id === id ? undoChange(row, before) : row)) } : old)));
  }
  return () => {
    for (const run of undo) run();
  };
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

/**
 * Changes a node. `optimistic` shows the change at once (a setting row that
 * saves as it changes) and puts it back if the server refuses; the edit form
 * leaves it off and waits.
 */
export function useUpdateNode({ optimistic = false }: { optimistic?: boolean } = {}) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, changes }: { id: string; changes: NodeChanges }) => {
      if (config.useMocks) return mockNodeStore.updateNode(id, changes);
      return (await apiFetch(`/api/node/nodes/${id}`, { method: 'PATCH', body: changes, schema: UpdatedNodeSchema })).node;
    },
    onMutate: async ({ id, changes }) => (optimistic ? { undo: await showChanges(client, id, changes) } : undefined),
    onError: (_error, _input, context) => context?.undo(),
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
