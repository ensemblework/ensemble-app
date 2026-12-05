import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockNodeAssignable } from '@/mocks/page-editor';

import { apiFetch } from '../client';
import { config } from '../config';
import { boardKeys } from './boards';
import { labelKeys } from './labels';
import { pageKeys, type Page } from './pages';
import { TaskSchema, taskKeys, type Task } from './pages-task';
import { todayKeys } from './today';

/**
 * Changing a page's properties from the phone, as the web's task page does
 * (`apps/hub-web/components/task/task-page.tsx`): Status through `POST /api/tasks/:id/move`
 * (moving a task someone asked for in a Node room out of Proposed answers them), everything else
 * through `PATCH /api/tasks/:id`. A page of its own has labels only: `PATCH /api/pages/:id`.
 * Server: `apps/hub-api/src/routes/tasks.ts`, `routes/board.ts` and `routes/pages.ts`.
 */

export const TASK_STATUSES = ['proposed', 'todo', 'in_progress', 'waiting_approval', 'blocked', 'done', 'dropped'] as const;
/** Most urgent first: Critical, High, Medium, Low. */
export const TASK_PRIORITIES = ['critical', 'p0', 'p1', 'p2'] as const;

export type TaskPatch = {
  status?: string;
  owner?: 'me' | 'agent' | 'unassigned';
  /** With a node or a crew: the owner becomes `node`. */
  assigneeNodeId?: string | null;
  assigneeRoomId?: string | null;
  priority?: string;
  /** A whole day (`dateOnlyDue`), or null for none. */
  due?: string | null;
  labels?: string[];
};

/** `nodeName`: the node or crew picked, shown at once while the change saves. */
export type TaskChange = { patch: TaskPatch; nodeName?: string };

/** The task as it shows while a change saves (and as it stays when the change saves). */
export function applyTaskPatch(task: Task, { patch, nodeName }: TaskChange): Task {
  const next: Task = { ...task };
  if (patch.status !== undefined) next.status = patch.status;
  if (patch.priority !== undefined) next.priority = patch.priority;
  if (patch.due !== undefined) next.due = patch.due;
  if (patch.labels !== undefined) next.labels = patch.labels;
  if (patch.owner !== undefined) Object.assign(next, { owner: patch.owner, nodeAssignee: null, assigneeNodeId: null, assigneeRoomId: null });
  if (patch.assigneeNodeId || patch.assigneeRoomId) {
    Object.assign(next, {
      owner: 'node',
      assigneeNodeId: patch.assigneeNodeId ?? null,
      assigneeRoomId: patch.assigneeRoomId ?? null,
      nodeAssignee: { name: nodeName ?? task.nodeAssignee?.name ?? 'A node' },
    });
  }
  return next;
}

/** A due date the person picked (`YYYY-MM-DD`), saved as the day itself, the same in every time zone (as the web). */
export const dateOnlyDue = (day: string) => `${day}T00:00:00.000Z`;

const MovedSchema = z.object({ answered: z.string().optional() }).loose();
// The saved task, when it reads as one: the change saved either way.
const PatchedSchema = z.object({ task: TaskSchema.optional().catch(undefined) }).loose();

/** Lists that show a task's properties: the board, Today, the pages tree, label counts. */
function refreshTaskLists(client: ReturnType<typeof useQueryClient>) {
  void client.invalidateQueries({ queryKey: boardKeys.all });
  void client.invalidateQueries({ queryKey: todayKeys.all });
  void client.invalidateQueries({ queryKey: pageKeys.directories() });
  void client.invalidateQueries({ queryKey: labelKeys.all });
}

/**
 * One change to a task's properties. The page shows it at once and goes back if the server
 * refuses (the error says why). `answered`: the message to the person who asked for the task in a Node room.
 */
export function useUpdateTask(taskId: string) {
  const client = useQueryClient();
  const key = taskKeys.detail(taskId);
  const mutationKey = ['task-update', taskId];
  // Several changes in a row (quick label taps): only the last one to finish writes the server's
  // answer, so an earlier answer never undoes a later change still on its way.
  const last = () => client.isMutating({ mutationKey }) <= 1;
  return useMutation({
    mutationKey,
    mutationFn: async ({ patch }: TaskChange): Promise<{ answered: string | null; task?: Task }> => {
      if (config.useMocks) return { answered: null };
      const path = `/api/tasks/${encodeURIComponent(taskId)}`;
      const { status, ...rest } = patch;
      let answered: string | null = null;
      if (status !== undefined) answered = (await apiFetch(`${path}/move`, { method: 'POST', body: { status }, schema: MovedSchema })).answered ?? null;
      if (!Object.keys(rest).length) return { answered };
      const { task } = await apiFetch(path, { method: 'PATCH', body: rest, schema: PatchedSchema });
      return { answered, task };
    },
    onMutate: async (change) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<Task>(key);
      if (previous) client.setQueryData<Task>(key, applyTaskPatch(previous, change));
      return { previous };
    },
    onSuccess: (result) => {
      if (result.task && last()) client.setQueryData<Task>(key, result.task);
    },
    onError: (_error, _change, context) => {
      if (context?.previous) client.setQueryData<Task>(key, context.previous);
    },
    onSettled: () => {
      if (!last()) return;
      // Mock mode keeps the change in the cache: a refetch would rebuild the fixture.
      if (!config.useMocks) void client.invalidateQueries({ queryKey: key });
      refreshTaskLists(client);
    },
  });
}

const PageLabelsSchema = z.object({ labels: z.array(z.string()) }).loose();

/** A page's labels (names from its board's list; a new name is added to the list): `PATCH /api/pages/:id`. */
export function useSetPageLabels(pageId: string) {
  const client = useQueryClient();
  const key = pageKeys.page({ kind: 'page', id: pageId });
  const mutationKey = ['page-labels', pageId];
  const last = () => client.isMutating({ mutationKey }) <= 1;
  return useMutation({
    mutationKey,
    mutationFn: (labels: string[]) =>
      config.useMocks ? Promise.resolve({ labels }) : apiFetch(`/api/pages/${encodeURIComponent(pageId)}`, { method: 'PATCH', body: { labels }, schema: PageLabelsSchema }),
    onMutate: async (labels) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<Page>(key);
      if (previous) client.setQueryData<Page>(key, { ...previous, labels });
      return { previous };
    },
    onSuccess: (result) => {
      const current = client.getQueryData<Page>(key);
      if (current && last()) client.setQueryData<Page>(key, { ...current, labels: result.labels });
    },
    onError: (_error, _labels, context) => {
      if (context?.previous) client.setQueryData<Page>(key, context.previous);
    },
    onSettled: () => {
      if (last()) refreshTaskLists(client);
    },
  });
}

/** My Ensemble Node nodes and crews, for a task's owner (`GET /api/node/assignable`, as the web's owner menu). */
const NodeAssignableSchema = z
  .object({
    nodes: z.array(z.object({ id: z.string(), slug: z.string(), name: z.string(), role: z.string().catch(''), paused: z.boolean().optional() }).loose()).catch([]),
    crews: z.array(z.object({ roomId: z.string(), title: z.string(), lead: z.object({ slug: z.string() }).loose().nullable().catch(null), members: z.number().catch(0) }).loose()).catch([]),
  })
  .loose();
export type NodeAssignable = z.infer<typeof NodeAssignableSchema>;
const NO_NODES: NodeAssignable = { nodes: [], crews: [] };

export function useNodeAssignable(enabled = true) {
  const query = useQuery({
    queryKey: ['node', 'assignable'],
    enabled,
    retry: false,
    staleTime: 60_000,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockNodeAssignable) : apiFetch('/api/node/assignable', { schema: NodeAssignableSchema, signal })),
  });
  // Ensemble on a computer has no Node: a refusal there means none.
  return query.data ?? NO_NODES;
}

const NodeWorkSchema = z
  .object({
    work: z.object({ node: z.object({ name: z.string(), slug: z.string() }).loose(), doing: z.string() }).loose().nullable(),
  })
  .loose();
export type NodeTaskWork = NonNullable<z.infer<typeof NodeWorkSchema>['work']>;

/** What a node is doing for this task that a change of owner would stop; null when nothing (or unknown). */
export async function fetchNodeTaskWork(taskId: string): Promise<NodeTaskWork | null> {
  if (config.useMocks) return null;
  try {
    return (await apiFetch(`/api/node/tasks/${encodeURIComponent(taskId)}/work`, { schema: NodeWorkSchema })).work;
  } catch {
    return null;
  }
}
