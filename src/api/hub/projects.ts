import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import type { PageDocument } from '@/dom/page-editor/page-doc';
import { mockProjectFor, mockProjects } from '@/mocks/projects';

import { apiFetch } from '../client';
import { config } from '../config';
import { boardKeys } from './boards';
import { PageDocumentSchema, pageKeys } from './pages';
import { taskKeys } from './pages-task';

/**
 * Projects, as the web's Context › Projects and project page show them: a project holds tasks
 * (each with its own page), deliverables, people, repositories and meeting notes.
 * Server, in ensemblework/ensemble: `apps/hub-api/src/routes/context.ts` (`/api/projects`),
 * `routes/tasks.ts` (`POST /api/tasks {projectId}`) and `routes/board.ts`
 * (`PATCH /api/deliverables/:id`). Live: the `context` event (kind `project`).
 */

export const ProjectStatusSchema = z.enum(['active', 'done']);

/** A row of `GET /api/projects`. */
export const ProjectSummarySchema = z
  .object({
    id: z.string(),
    name: z.string(),
    summary: z.string(),
    status: ProjectStatusSchema,
    taskCount: z.number(),
    deliverableCount: z.number(),
  })
  .loose();
export type ProjectSummary = z.infer<typeof ProjectSummarySchema>;

export const ProjectTaskSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    status: z.string(),
    priority: z.string().optional(),
    due: z.string().nullable().optional(),
  })
  .loose();
export type ProjectTask = z.infer<typeof ProjectTaskSchema>;

export const DeliverableSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    status: z.enum(['upcoming', 'completed']),
    due: z.string().nullable(),
  })
  .loose();
export type Deliverable = z.infer<typeof DeliverableSchema>;

/**
 * A project's stored page, read on its own so a page the phone cannot read (bad, or an older shape) never breaks the
 * project screen: it comes back as `{ content: null, contentUnreadable: true }`, and the page opens read-only.
 */
export function projectContentOf(raw: unknown): { content?: PageDocument | null; contentUnreadable?: boolean } {
  if (raw === undefined) return {};
  const page = PageDocumentSchema.nullable().safeParse(raw);
  return page.success ? { content: page.data } : { content: null, contentUnreadable: true };
}

/** `GET /api/projects/:id`: the project page (Prisma rows, so people and repos are nested). */
export const ProjectSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    summary: z.string(),
    /** Its Markdown, kept by the server from `content` (search, the assistant); older projects have only this. */
    notes: z.string(),
    /** The project's page, in the page editor's schema (the web edits it as a page); null before its first edit. */
    content: z.unknown().optional(),
    updatedAt: z.string().nullable().optional(),
    status: ProjectStatusSchema,
    people: z.array(z.object({ person: z.object({ id: z.string(), name: z.string() }).loose(), role: z.string().nullable().optional() }).loose()),
    repoLinks: z.array(z.object({ repo: z.object({ id: z.string(), fullName: z.string() }).loose() }).loose()),
    tasks: z.array(ProjectTaskSchema),
    deliverables: z.array(DeliverableSchema),
    /** Its meetings' notes, newest first (the hub sends up to 30). */
    meetingSessions: z.array(z.object({ id: z.string(), title: z.string(), startedAt: z.string(), status: z.string() }).loose()).optional(),
  })
  .loose()
  .transform(({ content, ...project }) => ({ ...project, ...projectContentOf(content) }));
export type Project = z.infer<typeof ProjectSchema>;

const ProjectListSchema = z.object({ projects: z.array(ProjectSummarySchema) });
const ProjectResponseSchema = z.object({ project: ProjectSchema });
const CreatedProjectSchema = z.object({ project: z.object({ id: z.string(), name: z.string() }).loose() });
const UndoSchema = z.object({ undoEntryId: z.string().nullable().optional() }).loose();
const CreatedTaskSchema = z.object({ task: z.object({ id: z.string(), title: z.string() }).loose(), undoEntryId: z.string().nullable().optional() });

export const projectKeys = {
  all: ['projects'] as const,
  list: () => [...projectKeys.all, 'list'] as const,
  detail: (id: string) => [...projectKeys.all, 'detail', id] as const,
};

export function fetchProjects(signal?: AbortSignal) {
  return apiFetch('/api/projects', { schema: ProjectListSchema, signal }).then((r) => r.projects);
}

export function fetchProject(id: string, signal?: AbortSignal) {
  return apiFetch(`/api/projects/${encodeURIComponent(id)}`, { schema: ProjectResponseSchema, signal }).then((r) => r.project);
}

/** Active projects first, then done ones, each by name (as the server orders them). */
export function useProjects() {
  return useQuery({
    queryKey: projectKeys.list(),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockProjects) : fetchProjects(signal)),
  });
}

export function useProject(id: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: projectKeys.detail(id),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockProjectFor(id)) : fetchProject(id, signal)),
  });
}

/** The list with one project changed (or left out), for a change that shows at once. */
function patchList(list: ProjectSummary[] | undefined, id: string, change: Partial<ProjectSummary> | null) {
  if (!list) return list;
  return change === null ? list.filter((row) => row.id !== id) : list.map((row) => (row.id === id ? { ...row, ...change } : row));
}

/** `POST /api/projects {name}`: a new project, named. */
export function useCreateProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (name: string): Promise<{ id: string; name: string }> => {
      if (config.useMocks) return { id: `pr-new-${Date.now().toString(36)}`, name };
      const { project } = await apiFetch('/api/projects', { method: 'POST', body: { name }, schema: CreatedProjectSchema });
      return project;
    },
    onSuccess: (project) => {
      client.setQueryData<ProjectSummary[]>(projectKeys.list(), (list) =>
        list ? [...list, { id: project.id, name: project.name, summary: '', status: 'active', taskCount: 0, deliverableCount: 0 }] : list,
      );
      if (config.useMocks)
        client.setQueryData<Project>(projectKeys.detail(project.id), { id: project.id, name: project.name, summary: '', notes: '', status: 'active', people: [], repoLinks: [], tasks: [], deliverables: [] });
    },
    onSettled: () => {
      if (!config.useMocks) void client.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
}

export type ProjectChange = { name?: string; summary?: string; status?: 'active' | 'done' };

/** `PATCH /api/projects/:id`: rename, the one-line summary, or mark done / reopen. */
export function useUpdateProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, change }: { id: string; change: ProjectChange }) => {
      if (config.useMocks) return;
      await apiFetch(`/api/projects/${encodeURIComponent(id)}`, { method: 'PATCH', body: change });
    },
    onMutate: ({ id, change }) => {
      const list = client.getQueryData<ProjectSummary[]>(projectKeys.list());
      const detail = client.getQueryData<Project>(projectKeys.detail(id));
      client.setQueryData<ProjectSummary[]>(projectKeys.list(), (rows) => patchList(rows, id, change));
      client.setQueryData<Project>(projectKeys.detail(id), (project) => (project ? { ...project, ...change } : project));
      return { list, detail };
    },
    onError: (_error, { id }, saved) => {
      client.setQueryData(projectKeys.list(), saved?.list);
      client.setQueryData(projectKeys.detail(id), saved?.detail);
    },
    onSettled: () => {
      if (!config.useMocks) void client.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
}

/** `DELETE /api/projects/:id`: to Trash, with Undo (`undoEntryId`). Its tasks stay. */
export function useDeleteProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<{ undoEntryId: string | null }> => {
      if (config.useMocks) return { undoEntryId: null };
      const result = await apiFetch(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE', schema: UndoSchema });
      return { undoEntryId: result.undoEntryId ?? null };
    },
    onSuccess: (_result, id) => {
      client.setQueryData<ProjectSummary[]>(projectKeys.list(), (rows) => patchList(rows, id, null));
    },
    // Not the deleted project itself: a screen still leaving it must not refetch it into an error.
    onSettled: () => {
      if (!config.useMocks) {
        void client.invalidateQueries({ queryKey: projectKeys.list() });
        void client.invalidateQueries({ queryKey: taskKeys.all });
      }
    },
  });
}

/** `POST /api/tasks {title, projectId, status: todo}`: a new task in the project, on the Ensemble board. */
export function useCreateProjectTask(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (title: string): Promise<{ id: string; title: string; undoEntryId: string | null }> => {
      if (config.useMocks) return { id: `t-new-${Date.now().toString(36)}`, title, undoEntryId: null };
      const { task, undoEntryId } = await apiFetch('/api/tasks', { method: 'POST', body: { title, projectId, status: 'todo', sourceKind: 'manual' }, schema: CreatedTaskSchema });
      return { id: task.id, title: task.title, undoEntryId: undoEntryId ?? null };
    },
    onSuccess: (task) => {
      client.setQueryData<Project>(projectKeys.detail(projectId), (project) =>
        project ? { ...project, tasks: [...project.tasks, { id: task.id, title: task.title, status: 'todo', due: null }] } : project,
      );
      client.setQueryData<ProjectSummary[]>(projectKeys.list(), (rows) => rows?.map((row) => (row.id === projectId ? { ...row, taskCount: row.taskCount + 1 } : row)));
    },
    onSettled: () => {
      if (config.useMocks) return;
      void client.invalidateQueries({ queryKey: projectKeys.all });
      void client.invalidateQueries({ queryKey: boardKeys.all });
      void client.invalidateQueries({ queryKey: pageKeys.directories() });
    },
  });
}

/** `PATCH /api/deliverables/:id {status}`: tick a deliverable off, or open it again. */
export function useToggleDeliverable(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, done }: { id: string; done: boolean }) => {
      if (config.useMocks) return;
      await apiFetch(`/api/deliverables/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status: done ? 'completed' : 'upcoming' } });
    },
    onMutate: ({ id, done }) => {
      const before = client.getQueryData<Project>(projectKeys.detail(projectId));
      client.setQueryData<Project>(projectKeys.detail(projectId), (project) =>
        project ? { ...project, deliverables: project.deliverables.map((row) => (row.id === id ? { ...row, status: done ? 'completed' : 'upcoming' } : row)) } : project,
      );
      return { before };
    },
    onError: (_error, _input, saved) => client.setQueryData(projectKeys.detail(projectId), saved?.before),
    onSettled: () => {
      if (!config.useMocks) void client.invalidateQueries({ queryKey: projectKeys.detail(projectId) });
    },
  });
}
