import { z } from 'zod';

import type { PageDocument } from '@/dom/page-editor/page-doc';
import { mockProjectFor } from '@/mocks/projects';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';
import { PageDocumentSchema, type PageVersion, type SavedPage } from './pages';
import { fetchProject, projectContentOf, type Project } from './projects';

/**
 * A project's page (its notes), edited in the page editor as the web edits it (`components/project/project-body.tsx`):
 * `GET /api/projects/:id` gives `content` (null before its first edit; older projects have only their Markdown
 * `notes`, shown read-only, as a task's notes are), and `PATCH /api/projects/:id {content, _base}` saves it. `_base`
 * is the content the edit was made from: when the project's page changed elsewhere since, the server refuses with
 * 409 (`SAVE_CONFLICT`, with the page as it found it in `current`), which the draft shows as a conflict (Reload, or
 * Keep mine). A project has no revision; its `updatedAt` stands in for one, so the echo of a save changes nothing and
 * a newer version comes in.
 */

const revisionOf = (updatedAt: string | null | undefined) => (updatedAt ? Date.parse(updatedAt) || 0 : 0);

/**
 * The same value to the server's save guard (a port of `sameSaveValue` in ensemblework/ensemble's
 * `packages/shared-types/src/save-merge.ts`): deep, and blind to key order, which `JSON.stringify` is not. A project
 * save whose content is the same as its base is skipped by the server, which answers with the current content, so the
 * phone never sends one (`usePageDraft`).
 */
export function sameSaveValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((value, index) => sameSaveValue(value, b[index]));
  if (!saveObject(a) || !saveObject(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && sameSaveValue(a[key], b[key]));
}
const saveObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * A project row as a page version. Its `updatedAt` is the revision: it only orders the versions the phone has seen (a
 * newer one replaces the page when there are no edits). The server never sees it: a save's guard is its `_base`.
 * A stored page the phone cannot read shows the Markdown notes read-only, with a line saying so (`unreadable`).
 */
export function projectVersionOf(project: Pick<Project, 'content' | 'contentUnreadable' | 'notes' | 'updatedAt'>): PageVersion {
  const content = project.content ?? null;
  if (project.contentUnreadable) return { revision: revisionOf(project.updatedAt), content: null, fromNotes: true, unreadable: true };
  return { revision: revisionOf(project.updatedAt), content, fromNotes: !content && project.notes.trim().length > 0 };
}

export async function fetchProjectNotesVersion(id: string, signal?: AbortSignal): Promise<PageVersion> {
  return projectVersionOf(config.useMocks ? mockProjectFor(id) : await fetchProject(id, signal));
}

/** A project's save refused because its page changed since `_base` (`SaveConflictError`). Another 409 is a failure. */
export const isProjectSaveConflict = (error: unknown): error is ApiError => error instanceof ApiError && error.status === 409 && error.code === 'SAVE_CONFLICT';

const ConflictSchema = z.object({ current: z.object({ content: z.unknown().optional(), notes: z.string().optional(), updatedAt: z.string().nullable().optional() }).loose() }).loose();

/** The project's page as the 409 found it (its body's `current`): the base for Keep mine and the page Reload shows. */
export function projectConflictVersion(error: unknown): PageVersion | null {
  if (!isProjectSaveConflict(error)) return null;
  const body = ConflictSchema.safeParse(error.data);
  if (!body.success) return null;
  const { content, notes = '', updatedAt } = body.data.current;
  return projectVersionOf({ ...projectContentOf(content), notes, updatedAt });
}

const SavedProjectSchema = z
  .object({
    project: z.object({ content: PageDocumentSchema.nullable().catch(null), notes: z.string().optional(), updatedAt: z.string().nullable().optional() }).loose(),
  })
  .loose();

export type SavedProjectNotes = SavedPage & { content: PageDocument; notes?: string };

/** Saves the project's page made from `base`; the answer is the stored page (the server names its blocks), its Markdown and its time. */
export async function saveProjectNotes(id: string, body: { revision: number; content: PageDocument; base: PageDocument | null }): Promise<SavedProjectNotes> {
  if (config.useMocks) return { revision: body.revision + 1, content: body.content, updatedAt: new Date().toISOString() };
  const { project } = await apiFetch(`/api/projects/${encodeURIComponent(id)}`, { method: 'PATCH', body: { content: body.content, _base: { content: body.base } }, schema: SavedProjectSchema });
  return { revision: revisionOf(project.updatedAt), content: project.content ?? body.content, notes: project.notes, updatedAt: project.updatedAt ?? null };
}
