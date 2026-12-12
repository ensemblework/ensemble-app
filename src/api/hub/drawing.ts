import { fetch } from 'expo/fetch';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';
import type { DrawingBackground } from '@/vendor/shared/drawing-backgrounds';

import { apiFetch, ApiError } from '../client';
import { config } from '../config';
import type { StoredElement } from './drawing-merge';

export { BATCH_BYTES, BATCH_MAX_ELEMENTS, compareIndex, dedupeById, orderElements, sameVersion, wins, type Refusal, type StoredElement, type Versioned } from './drawing-merge';

/**
 * Ink on a whiteboard or a page (hub-api routes/drawings.ts): the response shapes, the calls the sync makes, and
 * pictures as data URIs. The merge rule is in `drawing-merge.ts`. Contract: ensemblework/ensemble
 * docs/stylus-drawing-feature-plan.md, "Drawings API and sync".
 */

/**
 * What a drawing belongs to: a whiteboard, or a page, a task's page, a project page, meeting notes, a diagram or
 * a file (their routes' kinds). A task reaches its page's ink by the task's id; a file has a drawing page per page.
 */
export type DrawingTarget = { kind: 'whiteboard' | 'page' | 'task' | 'project' | 'meeting' | 'diagram' | 'file'; id: string };

/** The canvas key of a target's drawing (the web's `canvasKey`, so outbox keys read alike): known before its drawing exists. */
export function canvasKey(target: DrawingTarget, pageIndex = 0): string {
  return `${target.kind}:${target.id}:${pageIndex}`;
}

export const ElementSchema = z
  .object({ id: z.string(), type: z.string(), version: z.number(), versionNonce: z.number(), index: z.string().nullish(), isDeleted: z.boolean().optional() })
  .loose();

const RefusalSchema = z.object({ id: z.string(), code: z.string(), reason: z.string() }).loose();

/** `sourcePageIndex`: a file's drawing page says which page of the file it is. */
export const DrawingPageSummarySchema = z.object({ id: z.string(), seq: z.number(), elementCount: z.number().optional(), sourcePageIndex: z.number().nullable().optional() }).loose();
export type DrawingPageSummary = z.infer<typeof DrawingPageSummarySchema>;

export const DrawingDocumentSchema = z
  .object({
    id: z.string(),
    kind: z.string().optional(),
    pages: z.array(DrawingPageSummarySchema),
    /** A file's drawing: the file changed after its marks were made (its original's hash differs). */
    sourceChanged: z.boolean().optional(),
    /** The paper behind the ink (`DRAWING_BACKGROUNDS`; "none" when unset). Read with `drawingBackground`. */
    background: z.string().optional(),
  })
  .loose();
export type DrawingDocument = z.infer<typeof DrawingDocumentSchema>;

export const DrawingPageViewSchema = DrawingPageSummarySchema.extend({
  settings: z.object({ viewBackgroundColor: z.string().optional() }).loose().optional(),
}).loose();
export type DrawingPageView = z.infer<typeof DrawingPageViewSchema>;

const asStored = (elements: z.infer<typeof ElementSchema>[]) => elements as StoredElement[];

/**
 * The target as the hub stores it: a task's page is `page` with its `taskId` (`id` null while the task has notes
 * only). The sync keeps unsent ink under the stored key and also replays the task's key (`storedCanvasKeys`).
 */
export const DrawingTargetInfoSchema = z.object({ kind: z.string(), id: z.string().nullable(), taskId: z.string().nullable().optional() }).loose();
export type DrawingTargetInfo = z.infer<typeof DrawingTargetInfoSchema>;

/** The outbox keys of a stored target: its own first (where new entries go), then its task's for a task's page. */
export function storedCanvasKeys(target: DrawingTargetInfo, pageIndex = 0): string[] {
  const keys = target.id ? [`${target.kind}:${target.id}:${pageIndex}`] : [];
  if (target.taskId) keys.push(`task:${target.taskId}:${pageIndex}`);
  return keys;
}

export const DocumentReadSchema = z.object({ document: DrawingDocumentSchema.nullable(), target: DrawingTargetInfoSchema.optional() }).loose();
const DocumentOpenSchema = z.object({ document: DrawingDocumentSchema, target: DrawingTargetInfoSchema.optional() }).loose();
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

/**
 * `drawing.changed` on the hub stream: rows were written on `pageId`. It carries no elements. `kind` and `id` are
 * the stored target (a task's page is `page` with its `taskId`), for a screen whose drawing it has not read yet.
 */
export const DrawingChangedSchema = z
  .object({
    documentId: z.string(),
    pageId: z.string(),
    seq: z.number(),
    clientId: z.string().nullable().optional(),
    kind: z.string().optional(),
    id: z.string().optional(),
    taskId: z.string().nullable().optional(),
    /** The drawing's background changed (its `seq` is the page's own: nothing to fetch). */
    background: z.string().optional(),
  })
  .loose();
export type DrawingChangedNotice = z.infer<typeof DrawingChangedSchema>;

/** What the sync needs from the server, for one target's drawing. Mock mode passes a fake. */
export type DrawApi = {
  /**
   * The target's drawing document, null until its first stroke (a whiteboard's always exists, its id the
   * board's), and the target as stored.
   */
  document(target: DrawingTarget): Promise<{ document: DrawingDocument | null; target?: DrawingTargetInfo }>;
  /**
   * Makes the drawing document if it is missing (a page's first stroke, an older board). A file sends every page's
   * size, in its own units (PDF points, picture pixels).
   */
  open(target: DrawingTarget, pages?: { width: number; height: number }[]): Promise<{ document: DrawingDocument; target?: DrawingTargetInfo }>;
  page(target: DrawingTarget, pageId: string): Promise<DrawingPageRead>;
  /** Rows written after `since`, tombstones included. A 410 means read the whole page again. */
  changes(target: DrawingTarget, pageId: string, since: number): Promise<DrawingChanges>;
  write(target: DrawingTarget, pageId: string, body: { clientId: string; elements: StoredElement[]; lastInput?: 'pen' | 'pointer' }): Promise<DrawingWrite>;
  /**
   * The drawing's background (`PATCH /api/drawings/:kind/:id {background}`), making its document and page if they are
   * missing. Not for a file (400 `no_background`); a task with no page is 409 `no_page`.
   */
  background(target: DrawingTarget, background: DrawingBackground): Promise<{ document: DrawingDocument; target?: DrawingTargetInfo }>;
};

const base = (target: DrawingTarget) => `/api/drawings/${target.kind}/${encodeURIComponent(target.id)}`;
const pageBase = (target: DrawingTarget, pageId: string) => `${base(target)}/pages/${encodeURIComponent(pageId)}`;

/** The hub API with the signed-in key (`GET|POST /api/drawings/:kind/:id…`). */
export const liveDrawApi: DrawApi = {
  document: (target) => apiFetch(base(target), { schema: DocumentReadSchema }),
  open: (target, pages) => apiFetch(base(target), { method: 'POST', body: pages ? { pages } : {}, schema: DocumentOpenSchema }),
  page: (target, pageId) => apiFetch(pageBase(target, pageId), { schema: PageReadSchema }),
  changes: (target, pageId, since) => apiFetch(`${pageBase(target, pageId)}/elements?since=${since}`, { schema: ChangesSchema }),
  write: (target, pageId, body) => apiFetch(`${pageBase(target, pageId)}/elements`, { method: 'POST', body, schema: WriteSchema }),
  background: (target, background) => apiFetch(base(target), { method: 'PATCH', body: { background }, schema: DocumentOpenSchema }),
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
