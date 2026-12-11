import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockWhiteboardPicture, mockWhiteboards, mockWhiteboardThumbnail } from '@/mocks/whiteboards';

import { apiFetch, ApiError } from '../client';
import { config } from '../config';
import { fetchDataUri } from './drawing';
import { useModuleOn } from './shell';

/**
 * Whiteboards (ensemblework/ensemble, `apps/hub-api/src/routes/whiteboards.ts`): the list, a board's
 * title, background and archived state, its list picture, and the pictures placed on it. A board's ink
 * goes through `drawing.ts` and `drawing-sync.ts` as kind `whiteboard` (its id is its drawing document's).
 * The phone's key reaches every route (SYSTEM_DESIGN.md §13, S14 to S16).
 */

const PersonSchema = z.object({ id: z.string(), name: z.string() }).loose();

export const WhiteboardSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    updatedAt: z.string(),
    archivedAt: z.string().nullable(),
    updatedBy: PersonSchema.nullable().optional(),
    seq: z.number(),
    elementCount: z.number(),
    /** The page seq the stored list picture shows, or null when there is none yet. */
    thumbnailSeq: z.number().nullable(),
    /** The shared background colour, or null for white. */
    background: z.string().nullable(),
  })
  .loose();
export type Whiteboard = z.infer<typeof WhiteboardSchema>;

const ListSchema = z.object({ whiteboards: z.array(WhiteboardSchema) }).loose();
const OneSchema = z.object({ whiteboard: WhiteboardSchema }).loose();

export const whiteboardKeys = {
  all: ['whiteboards'] as const,
  lists: () => [...whiteboardKeys.all, 'list'] as const,
  list: (archived: boolean) => [...whiteboardKeys.lists(), archived ? 'archived' : 'active'] as const,
  details: () => [...whiteboardKeys.all, 'detail'] as const,
  detail: (id: string) => [...whiteboardKeys.details(), id] as const,
  /** Keyed by the seq the picture shows: a list refresh fetches only pictures that changed. */
  thumbnail: (id: string, seq: number | null) => [...whiteboardKeys.all, 'thumbnail', id, seq] as const,
};

/** The lists and the boards, not their pictures (each picture is keyed by its seq and never goes stale). */
export function refreshWhiteboards(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: whiteboardKeys.lists() });
  void client.invalidateQueries({ queryKey: whiteboardKeys.details() });
}

/** Whiteboards are a preview module (`drawings`): off in a space unless it is turned on there. */
export function useWhiteboardsOn(): boolean {
  return useModuleOn('drawings');
}

const base = (id: string) => `/api/whiteboards/${encodeURIComponent(id)}`;

/** `GET /api/whiteboards` (or `?archived=1`): newest change first, as the server sends them. */
export function useWhiteboards(archived = false, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: whiteboardKeys.list(archived),
    enabled,
    queryFn: async ({ signal }) =>
      config.useMocks
        ? mockWhiteboards.filter((board) => Boolean(board.archivedAt) === archived)
        : (await apiFetch(`/api/whiteboards${archived ? '?archived=1' : ''}`, { schema: ListSchema, signal })).whiteboards,
  });
}

/** `GET /api/whiteboards/:id`. A board removed or in another space answers 404 and is not retried. */
export function useWhiteboard(id: string) {
  const client = useQueryClient();
  return useQuery<Whiteboard, Error, Whiteboard, ReturnType<typeof whiteboardKeys.detail>>({
    queryKey: whiteboardKeys.detail(id),
    queryFn: async ({ signal }) => {
      if (config.useMocks) {
        const board = mockWhiteboards.find((row) => row.id === id);
        if (!board) throw new ApiError(404, 'Whiteboard not found');
        return board;
      }
      return (await apiFetch(base(id), { schema: OneSchema, signal })).whiteboard;
    },
    // The list row shows at once while the board loads.
    placeholderData: () => findListed(client, id),
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  });
}

function findListed(client: ReturnType<typeof useQueryClient>, id: string): Whiteboard | undefined {
  for (const archived of [false, true]) {
    const row = client.getQueryData<Whiteboard[]>(whiteboardKeys.list(archived))?.find((board) => board.id === id);
    if (row) return row;
  }
  return undefined;
}

/**
 * A board's list picture as a data URI, fetched with the key (`GET /api/whiteboards/:id/thumbnail`).
 * Keyed by the seq it shows, so a newer picture is fetched once and an older one stays until it arrives.
 */
export function useWhiteboardThumbnail(board: Pick<Whiteboard, 'id' | 'thumbnailSeq'>) {
  return useQuery({
    queryKey: whiteboardKeys.thumbnail(board.id, board.thumbnailSeq),
    queryFn: () => (config.useMocks ? Promise.resolve(mockWhiteboardThumbnail(board.id)) : fetchDataUri(`${base(board.id)}/thumbnail`)),
    enabled: board.thumbnailSeq !== null,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  });
}

/** A picture placed on a board, as a data URI for the canvas (`GET /api/whiteboards/:id/files/:fileId`). */
export function fetchWhiteboardPicture(id: string, fileId: string): Promise<string> {
  if (config.useMocks) return Promise.resolve(mockWhiteboardPicture);
  return fetchDataUri(`${base(id)}/files/${encodeURIComponent(fileId)}`);
}

const StoredPictureSchema = z.object({ fileId: z.string(), mimeType: z.string() }).loose();

/**
 * `PUT /api/whiteboards/:id/files/:fileId {data}`: a picture to place on the board, base64, under the SHA-256 of its
 * bytes (PNG, JPEG, GIF or WebP, up to 4 MB; the same picture again is a 200). Stored before its element is saved, as
 * the web does, so the board never holds an image whose picture is missing.
 */
export async function saveWhiteboardPicture(id: string, fileId: string, base64: string): Promise<{ fileId: string; mimeType: string }> {
  if (config.useMocks) return { fileId, mimeType: 'image/jpeg' };
  return apiFetch(`${base(id)}/files/${encodeURIComponent(fileId)}`, { method: 'PUT', body: { data: base64 }, schema: StoredPictureSchema });
}

/** `PUT /api/whiteboards/:id/thumbnail {seq, data}`: a JPEG of the board (the server takes WebP or JPEG). */
export async function saveWhiteboardThumbnail(id: string, seq: number, base64: string): Promise<void> {
  if (config.useMocks) return;
  await apiFetch(`${base(id)}/thumbnail`, { method: 'PUT', body: { seq, data: base64 } });
}

/** `POST /api/whiteboards {title}`: a new board, opened at once. */
export function useCreateWhiteboard() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (title: string): Promise<Whiteboard> => {
      if (config.useMocks) {
        const now = new Date().toISOString();
        const board: Whiteboard = { id: `wb-${Date.now().toString(36)}`, title, updatedAt: now, archivedAt: null, updatedBy: null, seq: 0, elementCount: 0, thumbnailSeq: null, background: null };
        mockWhiteboards.unshift(board);
        return board;
      }
      return (await apiFetch('/api/whiteboards', { method: 'POST', body: title ? { title } : {}, schema: OneSchema })).whiteboard;
    },
    onSuccess: (board) => {
      client.setQueryData(whiteboardKeys.detail(board.id), board);
      client.setQueryData<Whiteboard[]>(whiteboardKeys.list(false), (list) => (list ? [board, ...list.filter((row) => row.id !== board.id)] : list));
    },
    onSettled: () => {
      if (!config.useMocks) refreshWhiteboards(client);
    },
  });
}

type Change = { title?: string; archived?: boolean; background?: string | null };

/** `PATCH /api/whiteboards/:id`: rename, archive or restore, or change the shared background. Shown at once; put back if refused. */
export function useUpdateWhiteboard() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, change }: { id: string; change: Change }): Promise<Whiteboard | null> => {
      if (config.useMocks) {
        const board = mockWhiteboards.find((row) => row.id === id);
        if (board) Object.assign(board, applyChange(board, change));
        return board ?? null;
      }
      return (await apiFetch(base(id), { method: 'PATCH', body: change, schema: OneSchema })).whiteboard;
    },
    onMutate: async ({ id, change }) => {
      await Promise.all([client.cancelQueries({ queryKey: whiteboardKeys.lists() }), client.cancelQueries({ queryKey: whiteboardKeys.details() })]);
      const saved = [...client.getQueriesData<Whiteboard[]>({ queryKey: whiteboardKeys.lists() }), ...client.getQueriesData<Whiteboard>({ queryKey: whiteboardKeys.details() })];
      const edit = (board: Whiteboard) => (board.id === id ? applyChange(board, change) : board);
      client.setQueryData<Whiteboard>(whiteboardKeys.detail(id), (board) => (board ? edit(board) : board));
      for (const archived of [false, true]) {
        client.setQueryData<Whiteboard[]>(whiteboardKeys.list(archived), (list) => {
          if (!list) return list;
          const rest = list.filter((board) => board.id !== id);
          const moved = list.find((board) => board.id === id) ?? findListed(client, id);
          if (!moved) return list;
          const next = edit(moved);
          // Archiving moves the row from one list to the other.
          return Boolean(next.archivedAt) === archived ? (list.some((board) => board.id === id) ? list.map(edit) : [next, ...rest]) : rest;
        });
      }
      return { saved };
    },
    onError: (_error, _vars, context) => {
      for (const [key, data] of context?.saved ?? []) client.setQueryData(key, data);
    },
    onSuccess: (board) => {
      if (board) client.setQueryData(whiteboardKeys.detail(board.id), board);
    },
    onSettled: () => {
      if (!config.useMocks) refreshWhiteboards(client);
    },
  });
}

export function applyChange(board: Whiteboard, change: Change): Whiteboard {
  return {
    ...board,
    ...(change.title !== undefined ? { title: change.title } : {}),
    ...(change.background !== undefined ? { background: change.background } : {}),
    ...(change.archived !== undefined ? { archivedAt: change.archived ? (board.archivedAt ?? new Date().toISOString()) : null } : {}),
  };
}

/** A board's background when none was picked: the canvas is white (content, not the app's theme). */
export const BOARD_WHITE = '#ffffff';

/** The title a board shows: the server names an untitled one, but an empty title can arrive from elsewhere. */
export function whiteboardTitle(board: Pick<Whiteboard, 'title'>): string {
  return board.title.trim() || 'Untitled whiteboard';
}
