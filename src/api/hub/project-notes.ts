import { z } from 'zod';

import type { PageDocument } from '@/dom/page-editor/page-doc';
import { mockProjectFor } from '@/mocks/projects';

import { apiFetch } from '../client';
import { config } from '../config';
import { PageDocumentSchema, type PageVersion, type SavedPage } from './pages';
import { fetchProject, type Project } from './projects';

/**
 * A project's page (its notes), edited in the page editor as the web edits it (`components/project/project-body.tsx`):
 * `GET /api/projects/:id` gives `content` (null before its first edit; older projects have only their Markdown
 * `notes`, shown read-only, as a task's notes are), and `PATCH /api/projects/:id {content, _base}` saves it. `_base`
 * is the content the edit was made from: when the project's page changed elsewhere since, the server refuses with
 * 409 (`SAVE_CONFLICT`), which the draft shows as a conflict (Reload, or Keep mine). A project has no revision;
 * its `updatedAt` stands in for one, so the echo of a save changes nothing and a newer version comes in.
 */

const revisionOf = (updatedAt: string | null | undefined) => (updatedAt ? Date.parse(updatedAt) || 0 : 0);

export function projectVersionOf(project: Pick<Project, 'content' | 'notes' | 'updatedAt'>): PageVersion {
  const content = project.content ?? null;
  return { revision: revisionOf(project.updatedAt), content, fromNotes: !content && project.notes.trim().length > 0 };
}

export async function fetchProjectNotesVersion(id: string, signal?: AbortSignal): Promise<PageVersion> {
  return projectVersionOf(config.useMocks ? mockProjectFor(id) : await fetchProject(id, signal));
}

const SavedProjectSchema = z.object({ project: z.object({ content: PageDocumentSchema.nullable(), updatedAt: z.string().nullable().optional() }).loose() }).loose();

/** Saves the project's page made from `base`; the answer is the stored page (the server names its blocks) and its time. */
export async function saveProjectNotes(id: string, body: { revision: number; content: PageDocument; base: PageDocument | null }): Promise<SavedPage> {
  if (config.useMocks) return { revision: body.revision + 1, content: body.content, updatedAt: new Date().toISOString() };
  const { project } = await apiFetch(`/api/projects/${encodeURIComponent(id)}`, { method: 'PATCH', body: { content: body.content, _base: { content: body.base } }, schema: SavedProjectSchema });
  return { revision: revisionOf(project.updatedAt), content: project.content ?? body.content, updatedAt: project.updatedAt ?? null };
}
