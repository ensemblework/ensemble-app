import { fetch } from 'expo/fetch';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';

import { apiFetch, ApiError } from '../client';
import { config } from '../config';
import type { StoredElement } from './drawing-merge';

export { BATCH_BYTES, BATCH_MAX_ELEMENTS, compareIndex, dedupeById, orderElements, sameVersion, wins, type Refusal, type StoredElement, type Versioned } from './drawing-merge';

/**
 * Ink on a whiteboard (hub-api routes/drawings.ts, kind `whiteboard`): the response shapes, the calls the
 * sync makes, and pictures as data URIs. The merge rule is in `drawing-merge.ts`. Contract: ensemblework/
 * ensemble docs/stylus-drawing-feature-plan.md, "Drawings API and sync".
 */

export const ElementSchema = z
  .object({ id: z.string(), type: z.string(), version: z.number(), versionNonce: z.number(), index: z.string().nullish(), isDeleted: z.boolean().optional() })
  .loose();

const RefusalSchema = z.object({ id: z.string(), code: z.string(), reason: z.string() }).loose();

export const DrawingPageSummarySchema = z.object({ id: z.string(), seq: z.number(), elementCount: z.number().optional() }).loose();
export type DrawingPageSummary = z.infer<typeof DrawingPageSummarySchema>;

export const DrawingDocumentSchema = z.object({ id: z.string(), pages: z.array(DrawingPageSummarySchema) }).loose();
export type DrawingDocument = z.infer<typeof DrawingDocumentSchema>;

export const DrawingPageViewSchema = DrawingPageSummarySchema.extend({
  settings: z.object({ viewBackgroundColor: z.string().optional() }).loose().optional(),
}).loose();
export type DrawingPageView = z.infer<typeof DrawingPageViewSchema>;

const asStored = (elements: z.infer<typeof ElementSchema>[]) => elements as StoredElement[];

export const DocumentReadSchema = z.object({ document: DrawingDocumentSchema.nullable() }).loose();
export const PageReadSchema = z
  .object({ document: DrawingDocumentSchema, page: DrawingPageViewSchema, seq: z.number(), elements: z.array(ElementSchema).transform(asStored) })
  .loose();
export type DrawingPageRead = z.infer<typeof PageReadSchema>;
export const ChangesSchema = z.object({ seq: z.number(), elements: z.array(ElementSchema).transform(asStored) }).loose();
export type DrawingChanges = z.infer<typeof ChangesSchema>;
/**
 * `wrote`: whether `seq` is this batch's own; when false nothing was written and `seq` is the page's current
 * one. `kept`: the stored copy of each refused element the page already has, to put back.
 */
export const WriteSchema = z
  .object({
    seq: z.number(),
    wrote: z.boolean(),
    accepted: z.array(z.string()),
    superseded: z.array(ElementSchema).transform(asStored),
    refused: z.array(RefusalSchema),
    kept: z.array(ElementSchema).transform(asStored).optional(),
  })
  .loose();
export type DrawingWrite = z.infer<typeof WriteSchema>;

/** `drawing.changed` on the hub stream: rows were written on `pageId`. It carries no elements. */
export const DrawingChangedSchema = z
  .object({ documentId: z.string(), pageId: z.string(), seq: z.number(), clientId: z.string().nullable().optional() })
  .loose();
export type DrawingChangedNotice = z.infer<typeof DrawingChangedSchema>;

/** What the sync needs from the server, for one whiteboard. Mock mode passes a fake. */
export type DrawApi = {
  /** The whiteboard's drawing document (its id is the whiteboard's). */
  document(boardId: string): Promise<DrawingDocument | null>;
  /** Makes the drawing document if it is missing (an older board). */
  open(boardId: string): Promise<DrawingDocument>;
  page(boardId: string, pageId: string): Promise<DrawingPageRead>;
  /** Rows written after `since`, tombstones included. A 410 means read the whole page again. */
  changes(boardId: string, pageId: string, since: number): Promise<DrawingChanges>;
  write(boardId: string, pageId: string, body: { clientId: string; elements: StoredElement[]; lastInput?: 'pen' | 'pointer' }): Promise<DrawingWrite>;
};

const base = (boardId: string) => `/api/drawings/whiteboard/${encodeURIComponent(boardId)}`;
const pageBase = (boardId: string, pageId: string) => `${base(boardId)}/pages/${encodeURIComponent(pageId)}`;

/** The hub API with the signed-in key (`GET|POST /api/drawings/whiteboard/:id…`). */
export const liveDrawApi: DrawApi = {
  document: async (boardId) => (await apiFetch(base(boardId), { schema: DocumentReadSchema })).document,
  open: async (boardId) => (await apiFetch(base(boardId), { method: 'POST', body: {}, schema: z.object({ document: DrawingDocumentSchema }).loose() })).document,
  page: (boardId, pageId) => apiFetch(pageBase(boardId, pageId), { schema: PageReadSchema }),
  changes: (boardId, pageId, since) => apiFetch(`${pageBase(boardId, pageId)}/elements?since=${since}`, { schema: ChangesSchema }),
  write: (boardId, pageId, body) => apiFetch(`${pageBase(boardId, pageId)}/elements`, { method: 'POST', body, schema: WriteSchema }),
};

/** A picture from the API as a data URI, fetched with the signed-in key (thumbnails and pictures on a board). */
export async function fetchDataUri(path: string): Promise<string> {
  const token = useAuth.getState().token;
  const response = await fetch(`${config.apiUrl}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!response.ok) throw new ApiError(response.status, `The picture couldn't load (${response.status}).`);
  const type = response.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
  if (!type.startsWith('image/')) throw new ApiError(415, "That file isn't a picture.");
  return `data:${type};base64,${toBase64(new Uint8Array(await response.arrayBuffer()))}`;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}
