import { queryOptions, useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import type { PageDocument } from '@/dom/page-editor/page-doc';
import { mockMeetingFor } from '@/mocks/meetings';

import { apiFetch } from '../client';
import { config } from '../config';
import { PageDocumentSchema, type PageVersion, type SavedPage } from './pages';

/**
 * A meeting's notes: a meeting session in the hub (`/api/meetings/sessions/:id`, the web's Meetings), its title,
 * when it was, whether it has ended, who was there, and the notes as a page document (the same schema as a page;
 * the hub turns notes kept as plain text into blocks). Its ink is a drawing of kind `meeting`.
 */
export const MeetingSessionSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    content: PageDocumentSchema.nullable().optional(),
    status: z.string(),
    startedAt: z.string(),
    endedAt: z.string().nullable().optional(),
    projectId: z.string().nullable().optional(),
    updatedAt: z.string().nullable().optional(),
  })
  .loose();
export type MeetingSession = z.infer<typeof MeetingSessionSchema>;

export const MeetingSchema = z
  .object({
    session: MeetingSessionSchema,
    attendees: z.array(z.object({ id: z.string(), name: z.string() }).loose()).optional(),
  })
  .loose();
export type Meeting = z.infer<typeof MeetingSchema>;

export const meetingKeys = {
  all: ['meetings'] as const,
  detail: (id: string) => [...meetingKeys.all, id] as const,
};

export function fetchMeeting(id: string, signal?: AbortSignal): Promise<Meeting> {
  if (config.useMocks) return Promise.resolve(mockMeetingFor(id));
  return apiFetch(`/api/meetings/sessions/${encodeURIComponent(id)}`, { schema: MeetingSchema, signal });
}

/** `GET /api/meetings/sessions/:id`, as a query. */
export const meetingQuery = (id: string) => queryOptions({ queryKey: meetingKeys.detail(id), queryFn: ({ signal }) => fetchMeeting(id, signal) });

export function useMeeting(id: string, enabled = true) {
  return useQuery({ ...meetingQuery(id), enabled });
}

/** The people who were there, by name; ids the hub could not name (a person since deleted) are left out. */
export function attendeeNames(meeting: Pick<Meeting, 'attendees'>): string[] {
  return (meeting.attendees ?? []).filter((person) => person.name && person.name !== person.id).map((person) => person.name);
}

/**
 * The notes as the page draft edits them. A meeting has no revision: its `updatedAt` stands in for one, so the echo
 * of a save changes nothing and a newer version (saved on the web) comes in, as for a project's page.
 */
const revisionOf = (updatedAt: string | null | undefined) => (updatedAt ? Date.parse(updatedAt) || 0 : 0);

export function meetingVersionOf(session: Pick<MeetingSession, 'content' | 'updatedAt'>): PageVersion {
  // Null for notes never written, as the hub sends them: a save's `_base` must be what the hub has.
  return { revision: revisionOf(session.updatedAt), content: session.content ?? null, fromNotes: false };
}

export async function fetchMeetingNotesVersion(id: string, signal?: AbortSignal): Promise<PageVersion> {
  return meetingVersionOf((await fetchMeeting(id, signal)).session);
}

const SavedMeetingSchema = z.object({ session: MeetingSessionSchema }).loose();

/**
 * `PATCH /api/meetings/sessions/:id {content, _base}`: saves the notes made from `base`. When they changed elsewhere
 * since, the hub refuses with 409 (`SAVE_CONFLICT`), which the draft shows as a conflict (Reload, or Keep mine).
 */
export async function saveMeetingNotes(id: string, body: { revision: number; content: PageDocument; base: PageDocument | null }): Promise<SavedPage> {
  if (config.useMocks) return { revision: body.revision + 1, content: body.content, updatedAt: new Date().toISOString() };
  const { session } = await apiFetch(`/api/meetings/sessions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { content: body.content, _base: { content: body.base } },
    schema: SavedMeetingSchema,
  });
  return { revision: revisionOf(session.updatedAt), content: session.content ?? body.content, updatedAt: session.updatedAt ?? null };
}

/** `PATCH /api/meetings/sessions/:id {title}`. */
export function renameMeeting(id: string, title: string): Promise<{ session: MeetingSession }> {
  if (config.useMocks) return Promise.resolve({ session: { ...mockMeetingFor(id).session, title } });
  return apiFetch(`/api/meetings/sessions/${encodeURIComponent(id)}`, { method: 'PATCH', body: { title }, schema: SavedMeetingSchema });
}
