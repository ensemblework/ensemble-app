import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import type { PageDocument } from '@/dom/page-editor/page-doc';
import { mockMeetingFor } from '@/mocks/meetings';

import { ApiError, apiFetch } from '../client';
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

/** A meeting's notes refused because they changed since `_base` (`SaveConflictError`). Another 409 is a failure. */
export const isMeetingSaveConflict = (error: unknown): error is ApiError => error instanceof ApiError && error.status === 409 && error.code === 'SAVE_CONFLICT';

const ConflictSchema = z.object({ current: z.object({ content: z.unknown().optional(), updatedAt: z.string().nullable().optional() }).loose() }).loose();

/** The notes as the 409 found them (its body's `current`): the base for Keep mine and what Reload shows. Null when the body says nothing usable. */
export function meetingConflictVersion(error: unknown): PageVersion | null {
  if (!isMeetingSaveConflict(error)) return null;
  const body = ConflictSchema.safeParse(error.data);
  if (!body.success) return null;
  const content = PageDocumentSchema.nullable().safeParse(body.data.current.content ?? null);
  return content.success ? meetingVersionOf({ content: content.data, updatedAt: body.data.current.updatedAt }) : null;
}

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

/** Renames a meeting: the title shows at once and goes back if the hub refuses it. */
export function useRenameMeeting() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => renameMeeting(id, title),
    onMutate: ({ id, title }) => {
      const before = client.getQueryData<Meeting>(meetingKeys.detail(id));
      client.setQueryData<Meeting>(meetingKeys.detail(id), (meeting) => (meeting ? { ...meeting, session: { ...meeting.session, title } } : meeting));
      return { before };
    },
    onError: (_error, { id }, saved) => client.setQueryData(meetingKeys.detail(id), saved?.before),
    onSettled: (_data, _error, { id }) => client.invalidateQueries({ queryKey: meetingKeys.detail(id) }),
  });
}
