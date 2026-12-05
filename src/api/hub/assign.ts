import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockAssignTask, mockEarlierRuns, mockToolCatalog } from '@/mocks/assign';
import { mockAgents } from '@/mocks/agents';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';
import { DeviceSchema, deviceKeys, mockDevices, type Device } from './devices';
import { taskKeys } from './pages-task';
import { threadKeys, type ThreadImage } from './threads';
import { threadTurnInput, type ThreadTurn } from './assign-rules';

/**
 * Assign to an agent (`src/app/assign.tsx`) and a New thread's first message.
 * Server (ensemblework/ensemble `apps/hub-api/src`):
 * - `POST /api/agent/assign` (`routes/agents.ts`, `workspace/assign.ts`) → `{jobId, threadId?}`.
 * - `GET /api/devices` → `{serverRunner, devices}`: whether this Hub runs code itself (its operator only).
 * - `GET /api/agent/earlier-runs?deviceId&taskId` (a paired computer) or `GET /api/workspace/checkouts?taskId`
 *   (this server): earlier runs to continue.
 * - `POST /api/workspace/resolve-folder {path}`: a folder on this server, checked.
 * - `GET /api/tools`: connected apps, for "Connected apps" (a run may leave some off).
 * - `GET /api/tasks/:id`: the task's title and complexity (Auto follows its tier).
 * - `POST /api/agent/threads` then `POST /api/agent/assign {chat: true, surface: "code"}`: a new thread.
 * The bodies are built in `assign-rules.ts`.
 */

const RunnersSchema = z.object({ serverRunner: z.boolean().optional(), devices: z.array(DeviceSchema).catch([]) }).loose();
export type Runners = { devices: Device[]; serverRunner: boolean };

export const assignKeys = {
  all: ['assign'] as const,
  /** Under the devices key, so a device change refreshes it too. */
  runners: () => [...deviceKeys.all, 'runners'] as const,
  earlier: (place: string, taskId: string) => [...assignKeys.all, 'earlier', place, taskId] as const,
  tools: () => [...assignKeys.all, 'tools'] as const,
  task: (taskId: string) => [...assignKeys.all, 'task', taskId] as const,
};

/** Paired computers, and whether this Hub runs code itself. */
export function useRunners(enabled = true) {
  return useQuery({
    queryKey: assignKeys.runners(),
    enabled,
    refetchInterval: enabled ? 15_000 : false,
    queryFn: async ({ signal }): Promise<Runners> => {
      if (config.useMocks) return { devices: mockDevices, serverRunner: false };
      const data = await apiFetch('/api/devices', { schema: RunnersSchema, signal });
      return { devices: data.devices, serverRunner: data.serverRunner === true };
    },
  });
}

const AssignTaskSchema = z.object({ task: z.object({ id: z.string(), title: z.string(), complexity: z.string().optional(), projectId: z.string().nullable().optional() }).loose() }).loose();
export type AssignTask = z.infer<typeof AssignTaskSchema>['task'];

/** The task being assigned: its title, and the complexity whose tier Auto follows. */
export function useAssignTask(taskId: string | null) {
  return useQuery({
    queryKey: assignKeys.task(taskId ?? ''),
    enabled: Boolean(taskId),
    queryFn: ({ signal }) =>
      config.useMocks ? Promise.resolve(mockAssignTask(taskId!)) : apiFetch(`/api/tasks/${encodeURIComponent(taskId!)}`, { schema: AssignTaskSchema, signal }).then((r) => r.task),
  });
}

const EarlierRunSchema = z
  .object({ jobId: z.string(), taskId: z.string().nullable().optional(), title: z.string(), status: z.string(), folder: z.string().default(''), branch: z.string().default(''), sessionDeleted: z.boolean().optional() })
  .loose();
export type EarlierRun = z.infer<typeof EarlierRunSchema>;
const EarlierSchema = z.object({ checkouts: z.array(EarlierRunSchema).catch([]) }).loose();

/** Earlier runs the new one can continue: on the chosen computer, or on this server (`deviceId` null). */
export function useEarlierRuns(deviceId: string | null, taskId: string, enabled: boolean) {
  return useQuery({
    queryKey: assignKeys.earlier(deviceId ?? 'server', taskId),
    enabled,
    queryFn: async ({ signal }): Promise<EarlierRun[]> => {
      if (config.useMocks) return mockEarlierRuns(taskId);
      const query = taskId ? `taskId=${encodeURIComponent(taskId)}` : '';
      const path = deviceId ? `/api/agent/earlier-runs?deviceId=${encodeURIComponent(deviceId)}${query ? `&${query}` : ''}` : `/api/workspace/checkouts${query ? `?${query}` : ''}`;
      return (await apiFetch(path, { schema: EarlierSchema, signal })).checkouts;
    },
  });
}

const EARLIER_STATUS: Record<string, string> = { succeeded: 'done', failed: 'failed', interrupted: 'interrupted', cancelled: 'stopped', blocked: 'blocked' };

/** One earlier run in the Continue list: which task, how it ended (or that the new run waits for it), its branch and folder (`earlierRunLabel`). */
export function earlierRunLabel(row: EarlierRun, taskId: string): { title: string; detail: string } {
  const waiting = ['queued', 'claimed', 'running', 'waiting_approval', 'stopping'].includes(row.status);
  const where = row.folder ? (row.folder.split(/[\\/]/).filter(Boolean).pop() ?? row.folder) : '';
  return {
    title: row.taskId && row.taskId === taskId ? `${row.title} (this task)` : row.title,
    detail: [waiting ? 'not finished yet, waits for it' : (EARLIER_STATUS[row.status] ?? row.status), row.branch, where, row.sessionDeleted ? 'its agent session was deleted: a new one starts there' : ''].filter(Boolean).join(' · '),
  };
}

const ResolvedSchema = z.object({ path: z.string(), git: z.boolean(), branch: z.string().nullable().optional() }).loose();

/** A folder on this server, checked: its real path, and whether it is a git repository. */
export function resolveServerFolder(path: string): Promise<{ ok: boolean; path: string; text: string }> {
  if (config.useMocks) return Promise.resolve({ ok: true, path, text: 'Git repository · on main' });
  return apiFetch('/api/workspace/resolve-folder', { method: 'POST', body: { path }, schema: ResolvedSchema }).then(
    (result) => ({ ok: true, path: result.path, text: result.git ? `Git repository${result.branch ? ` · on ${result.branch}` : ''}` : 'Not a git repository, changes will not be reviewable in Code' }),
    (error: unknown) => ({ ok: false, path, text: error instanceof Error ? error.message : 'That folder could not be checked.' }),
  );
}

const ToolCatalogSchema = z
  .object({
    apps: z
      .array(z.object({ key: z.string(), name: z.string(), blocked: z.string().optional(), tools: z.array(z.object({ name: z.string(), title: z.string() }).loose()).catch([]) }).loose())
      .catch([]),
  })
  .loose();
export type ToolApp = z.infer<typeof ToolCatalogSchema>['apps'][number];

/** Connected apps a run may use. Null when the key may not read them (403): the row is left out then. */
export function useToolCatalog(enabled: boolean) {
  return useQuery({
    queryKey: assignKeys.tools(),
    enabled,
    staleTime: 30_000,
    retry: false,
    queryFn: async ({ signal }): Promise<ToolApp[] | null> => {
      if (config.useMocks) return ToolCatalogSchema.parse(mockToolCatalog).apps;
      try {
        return (await apiFetch('/api/tools', { schema: ToolCatalogSchema, signal })).apps;
      } catch (error) {
        if (error instanceof ApiError && error.status === 403) return null;
        throw error;
      }
    },
  });
}

const AssignedSchema = z.object({ jobId: z.string(), threadId: z.string().optional() }).loose();
export type Assigned = z.infer<typeof AssignedSchema>;

/** Send an assignment. The task and its runs refresh afterwards. */
export function useAssign() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>): Promise<Assigned> =>
      config.useMocks ? Promise.resolve({ jobId: `job-mock-${Date.now()}` }) : apiFetch('/api/agent/assign', { method: 'POST', body, schema: AssignedSchema }),
    onSettled: (_data, _error, body) => {
      const taskId = typeof body.taskId === 'string' ? body.taskId : null;
      if (taskId) {
        void client.invalidateQueries({ queryKey: taskKeys.detail(taskId) });
        void client.invalidateQueries({ queryKey: taskKeys.runs(taskId) });
      }
      void client.invalidateQueries({ queryKey: threadKeys.list() });
    },
  });
}

const CreatedSchema = z.object({ thread: z.object({ id: z.string() }).loose() }).loose();

export type StartCodeThread = ThreadTurn & { prompt: string; title: string | null; images: readonly ThreadImage[] };

/**
 * Start a thread as the web's Code tab does: the thread (a task), its images as files tagged with it, then
 * its first message with the run profile's settings and the model, thinking and context picked. If the
 * message is refused the empty thread is deleted again, so a retry does not leave one behind.
 */
export function useStartCodeThread() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: StartCodeThread): Promise<{ threadId: string }> => {
      if (config.useMocks) return { threadId: mockAgents.liveThreadId };
      const created = await apiFetch('/api/agent/threads', {
        method: 'POST',
        body: { deviceId: input.deviceId, folder: input.folder, message: input.prompt, ...(input.title ? { title: input.title } : {}) },
        schema: CreatedSchema,
      });
      const threadId = created.thread.id;
      try {
        for (const image of input.images) {
          await apiFetch('/api/documents', { method: 'POST', body: { filename: image.filename, mediaType: image.mediaType, dataBase64: image.base64, tags: { taskIds: [threadId] } } });
        }
        await apiFetch('/api/agent/assign', { method: 'POST', body: { ...threadTurnInput(input, input.prompt), taskId: threadId }, schema: AssignedSchema });
      } catch (error) {
        await apiFetch(`/api/tasks/${threadId}`, { method: 'DELETE' }).catch(() => undefined);
        throw error;
      }
      return { threadId };
    },
    onSuccess: () => {
      if (!config.useMocks) void client.invalidateQueries({ queryKey: threadKeys.list() });
    },
  });
}
