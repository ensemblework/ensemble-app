import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { fetch } from 'expo/fetch';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';
import type { PageDocument, PageNode } from '@/dom/page-editor/page-doc';
import { mockPageDirectory, mockPageFor, mockTaskPageFor } from '@/mocks/pages';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';
import { taskKeys, taskQuery } from './pages-task';

/**
 * Pages: the page directory (the Pages tab's tree), one page, a task's page, and saving.
 * Server: `apps/hub-api/src/routes/pages.ts`, `routes/tasks.ts` (task pages) and
 * `src/pages/store.ts` / `src/pages/boards.ts` (`pageDirectory`) in ensemblework/ensemble.
 *
 * Page content is TipTap / ProseMirror JSON (`src/dom/page-editor/page-doc.ts`): nodes are
 * checked for a `type` only and kept whole, so nothing the phone does not know is dropped.
 */

const PageNodeSchema = z.object({ type: z.string() }).loose() as unknown as z.ZodType<PageNode>;
export const PageDocumentSchema = z.object({ type: z.literal('doc'), content: z.array(PageNodeSchema) }).loose() as unknown as z.ZodType<PageDocument>;

/** A row of `GET /api/pages?all=true`: every page and task page, with its board. */
export const DirectoryPageSchema = z
  .object({
    id: z.string(),
    /** `task`: a task's page; its id is the task's id. */
    kind: z.enum(['page', 'task']),
    title: z.string(),
    parentId: z.string().nullable(),
    board: z.object({ id: z.string(), title: z.string() }).nullable(),
    /** The column it is in on a custom board. */
    columnId: z.string().nullable().optional(),
    updatedAt: z.string(),
    /** With a search: the words around the first match. */
    snippet: z.string().optional(),
  })
  .loose();
export type DirectoryPage = z.infer<typeof DirectoryPageSchema>;

const DirectorySchema = z.object({ pages: z.array(DirectoryPageSchema) });

/** `GET /api/pages/:id`: a page of its own (not a task's). */
export const PageSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    parentId: z.string().nullable(),
    /** The pages above it, from the top down (the breadcrumb). */
    ancestors: z.array(z.object({ id: z.string(), title: z.string(), taskId: z.string().nullable() }).loose()).optional(),
    revision: z.number(),
    content: PageDocumentSchema.nullable(),
    labels: z.array(z.string()),
    updatedAt: z.string().nullable(),
  })
  .loose();
export type Page = z.infer<typeof PageSchema>;

/** `GET /api/tasks/:id/page`: a task's page. Older tasks have notes and no content yet. */
export const TaskPageSchema = z
  .object({
    taskId: z.string(),
    revision: z.number(),
    content: PageDocumentSchema.nullable(),
    notes: z.string(),
    updatedAt: z.string().nullable(),
  })
  .loose();
export type TaskPage = z.infer<typeof TaskPageSchema>;

/**
 * A page to read or save: a page of its own, a task's page (by the task's id), a project's page (its notes, by
 * the project's id: `project-notes.ts`), or a meeting's notes (by the meeting's id: `meetings.ts`).
 */
export type PageTarget = { kind: 'page' | 'task' | 'project' | 'meeting'; id: string };
/** A page the pages routes read and save (a project's and a meeting's go through their own routes). */
export type PageOrTaskTarget = { kind: 'page' | 'task'; id: string };

const pagePath = (target: PageOrTaskTarget) =>
  target.kind === 'page' ? `/api/pages/${encodeURIComponent(target.id)}` : `/api/tasks/${encodeURIComponent(target.id)}/page`;

export const pageKeys = {
  all: ['pages'] as const,
  /** Every directory list, whatever the search. */
  directories: () => [...pageKeys.all, 'directory'] as const,
  directory: (query = '') => [...pageKeys.directories(), query] as const,
  page: (target: PageTarget) => [...pageKeys.all, target.kind, target.id] as const,
};

export function fetchPageDirectory(query = '', signal?: AbortSignal) {
  const q = query.trim() ? `&q=${encodeURIComponent(query.trim())}` : '';
  return apiFetch(`/api/pages?all=true${q}`, { schema: DirectorySchema, signal }).then((r) => r.pages);
}

export function fetchPage(id: string, signal?: AbortSignal) {
  return apiFetch(pagePath({ kind: 'page', id }), { schema: PageSchema, signal });
}

export function fetchTaskPage(taskId: string, signal?: AbortSignal) {
  return apiFetch(pagePath({ kind: 'task', id: taskId }), { schema: TaskPageSchema, signal });
}

/** The revision and content to edit, from either kind of page. */
export async function fetchPageVersion(target: PageOrTaskTarget, signal?: AbortSignal): Promise<PageVersion> {
  if (config.useMocks) return pageVersionOf(target.kind === 'page' ? mockPageFor(target.id) : mockTaskPageFor(target.id));
  const page = target.kind === 'page' ? await fetchPage(target.id, signal) : await fetchTaskPage(target.id, signal);
  return pageVersionOf(page);
}

/** `GET /api/pages?all=true` (with a search, `&q=`), as a query. */
export const pageDirectoryQuery = (query = '') =>
  queryOptions({
    queryKey: pageKeys.directory(query.trim()),
    queryFn: ({ signal }) => {
      if (!config.useMocks) return fetchPageDirectory(query, signal);
      const words = query.trim().toLowerCase();
      return Promise.resolve(words ? mockPageDirectory.filter((page) => page.title.toLowerCase().includes(words)) : mockPageDirectory);
    },
  });

export function usePageDirectory(query = '', enabled = true) {
  return useQuery({ ...pageDirectoryQuery(query), enabled });
}

/** `GET /api/pages/:id`, as a query: shared by `usePage` and `prefetchPage`. */
export const pageQuery = (id: string) =>
  queryOptions({
    queryKey: pageKeys.page({ kind: 'page', id }),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockPageFor(id)) : fetchPage(id, signal)),
  });

/** `GET /api/tasks/:id/page`, as a query: shared by `useTaskPage` and `prefetchPage`. */
export const taskPageQuery = (taskId: string) =>
  queryOptions({
    queryKey: pageKeys.page({ kind: 'task', id: taskId }),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockTaskPageFor(taskId)) : fetchTaskPage(taskId, signal)),
  });

export function usePage(id: string, enabled = true) {
  return useQuery({ ...pageQuery(id), enabled });
}

export function useTaskPage(taskId: string, enabled = true) {
  return useQuery({ ...taskPageQuery(taskId), enabled });
}

/**
 * Starts loading a page before its screen opens (a row's or card's `onPressIn`, a link tapped
 * in a page), so the content is usually there when the screen slides in. A task's page loads
 * the task (title and properties) with it. Fresh data (30 s, the app's stale time) is not asked for again.
 */
export function prefetchPage(client: QueryClient, target: PageOrTaskTarget) {
  if (target.kind === 'page') {
    void client.prefetchQuery(pageQuery(target.id));
    return;
  }
  void client.prefetchQuery(taskPageQuery(target.id));
  void client.prefetchQuery(taskQuery(target.id));
}

/** `prefetchPage` with this app's query client: `onPressIn={() => prefetch(target)}`. */
export function usePrefetchPage() {
  const client = useQueryClient();
  return useCallback((target: PageOrTaskTarget) => prefetchPage(client, target), [client]);
}

/**
 * The page's row in the page list, if the list is already loaded: its title (and board) show
 * at once while the page itself loads. Never fetches the list.
 */
export function useListedPage(target: PageTarget): DirectoryPage | undefined {
  const { id, kind } = target;
  const directory = useQuery({
    ...pageDirectoryQuery(),
    enabled: false,
    select: useCallback((pages: DirectoryPage[]) => pages.find((page) => page.id === id && page.kind === kind), [id, kind]),
  });
  return directory.data;
}

/** What the editor needs from a page: the revision a save must name, and the content. */
export type PageVersion = {
  revision: number;
  content: PageDocument | null;
  /**
   * The page has no content yet, only a task's notes (Markdown). The web turns the notes into
   * blocks when it opens them and saves that on the first edit; the phone does not convert
   * Markdown, so show these pages read-only.
   */
  fromNotes: boolean;
  /** Its stored content is not a page the phone can read (shown read-only, as notes, with a line saying so). */
  unreadable?: boolean;
};

export function pageVersionOf(page: Page | TaskPage): PageVersion {
  const notes = typeof page.notes === 'string' ? page.notes : '';
  return { revision: page.revision, content: page.content, fromNotes: !page.content && notes.trim().length > 0 };
}

const SavedPageSchema = z.object({ revision: z.number(), content: PageDocumentSchema.nullable(), updatedAt: z.string().nullable() }).loose();
export type SavedPage = z.infer<typeof SavedPageSchema>;

/**
 * `PUT /api/pages/:id` or `PUT /api/tasks/:id/page` with the revision the edit started from.
 * Someone else saved in between: 409 (`isSaveConflict`), and nothing is written.
 */
export async function savePage(target: PageOrTaskTarget, body: { revision: number; content: PageDocument }): Promise<SavedPage> {
  if (config.useMocks) return { revision: body.revision + 1, content: body.content, updatedAt: new Date().toISOString() };
  return apiFetch(pagePath(target), { method: 'PUT', body, schema: SavedPageSchema });
}

/**
 * A page's or a task's page's save refused because someone saved first. The pages routes answer that 409 with
 * `REVISION_CONFLICT`, or (`PUT /api/pages/:id`, `/api/tasks/:id/page` today) with no code at all; another 409 is a
 * failure, not a conflict. (A project's page has its own: `isProjectSaveConflict`.)
 */
export const isSaveConflict = (error: unknown) => error instanceof ApiError && error.status === 409 && (error.code === undefined || error.code === 'REVISION_CONFLICT');

/**
 * Where a mention opens on the web app (`mentionHref` in shared-types), for the kinds the phone
 * has no screen for. Null for a date, which opens nothing.
 */
export function mentionWebUrl(mention: { kind: string; id: string; label: string }): string | null {
  const id = encodeURIComponent(mention.id);
  const label = encodeURIComponent(mention.label);
  const path: Record<string, string> = {
    task: `/tasks/${id}`,
    project: `/projects/${id}`,
    people: `/context?tab=people&search=${label}`,
    repo: `/context?tab=repos&search=${label}`,
    skill: `/skills?skill=${id}`,
    diagram: `/diagrams/${id}`,
    plot: mention.id.includes('/') ? `/plots?space=${encodeURIComponent(mention.id.split('/')[0]!)}&tile=${mention.id.split('/')[1]}` : `/plots/${id}`,
    dataset: '/plots',
    file: `/files/${id}`,
    deliverable: `/today?deliverable=${id}`,
    page: `/pages/${id}`,
    meeting: `/meetings?session=${id}`,
  };
  return path[mention.kind] ? `${config.webUrl}${path[mention.kind]}` : null;
}

/** The page on the web app, for Share and "Open on the web". */
export function pageWebUrl(target: PageTarget) {
  if (target.kind === 'meeting') return `${config.webUrl}/meetings?session=${encodeURIComponent(target.id)}`;
  return `${config.webUrl}/${target.kind === 'page' ? 'pages' : target.kind === 'task' ? 'tasks' : 'projects'}/${encodeURIComponent(target.id)}`;
}

const CreatedPageSchema = z.object({ page: z.object({ id: z.string(), title: z.string() }).loose() });

/**
 * `POST /api/pages`: a new, empty page of its own (the Pages header's compose button), or one
 * inside a page or a task's page (`/` Page in the editor; the server refuses one nested too deep).
 */
export function useCreatePage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (parent?: PageOrTaskTarget) => {
      if (config.useMocks) return { id: `pg-new-${Date.now().toString(36)}`, title: 'Untitled' };
      const body = parent ? (parent.kind === 'page' ? { parentId: parent.id } : { parentTaskId: parent.id }) : {};
      const { page } = await apiFetch('/api/pages', { method: 'POST', body, schema: CreatedPageSchema });
      return page;
    },
    onSettled: () => client.invalidateQueries({ queryKey: pageKeys.directories() }),
  });
}

/**
 * Renames a page: `PATCH /api/pages/:id { title }`, or for a task's page the task's title
 * (`PATCH /api/tasks/:id { title }`).
 */
export function useRenamePage(target: PageOrTaskTarget) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (title: string) => {
      if (config.useMocks) return;
      const path = target.kind === 'page' ? `/api/pages/${encodeURIComponent(target.id)}` : `/api/tasks/${encodeURIComponent(target.id)}`;
      await apiFetch(path, { method: 'PATCH', body: { title } });
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: pageKeys.all });
      void client.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}

/**
 * An image kept in Files (`fileId` on an image node), as a data URI for the editor's web view,
 * which cannot send the signed-in key itself.
 */
export async function fetchPageImage(fileId: string): Promise<string> {
  if (config.useMocks) throw new ApiError(404, 'Mock mode has no files.');
  const token = useAuth.getState().token;
  const response = await fetch(`${config.apiUrl}/api/documents/${encodeURIComponent(fileId)}/original`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new ApiError(response.status, `Image couldn't load (${response.status})`);
  const type = response.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
  if (!type.startsWith('image/')) throw new ApiError(415, "That file isn't an image.");
  return `data:${type};base64,${toBase64(new Uint8Array(await response.arrayBuffer()))}`;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}
