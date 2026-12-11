import { File } from 'expo-file-system';

import { config } from '@/api/config';
import { mockFileBase64, mockFileDrawApi } from '@/mocks/file-annotate';

import { downloadDocument, type FileRecord } from './documents';
import { fileExtension } from './documents-view';
import { liveDrawApi, type DrawApi } from './drawing';

/**
 * File annotation on a tablet (docs/SYSTEM_DESIGN.md §3, "File annotation"): which files take ink, the file's bytes
 * for the annotation screen, and the drawing API for a file's ink (`/api/drawings/file/:id`, one drawing page per
 * source page; ensemblework/ensemble `apps/hub-api/src/routes/drawings.ts`).
 */

/** Raster pictures, as the web annotates them. SVG is not a bitmap; HEIC and TIFF have no web preview. */
const RASTER = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp']);

/** The most pages a file's drawing has (the hub's `FILE_PAGES_MAX`): a longer PDF opens without ink. */
export const FILE_INK_PAGES_MAX = 2_000;

/** The largest file the screen opens: its bytes cross into the web view whole. */
export const ANNOTATE_BYTES_MAX = 60 * 1024 * 1024;

const PPTX_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

/** How a file is annotated, as the web annotates it: a PDF drawn by pdf.js, a picture, a PowerPoint deck's slides, or not at all. */
export function annotationKind(file: Pick<FileRecord, 'format' | 'filename' | 'mediaType'>): 'pdf' | 'image' | 'slides' | null {
  const ext = fileExtension(file);
  if (ext === 'pdf' || file.mediaType === 'application/pdf') return 'pdf';
  if (ext === 'pptx' || file.mediaType === PPTX_TYPE) return 'slides';
  if (RASTER.has(ext)) return 'image';
  return null;
}

/** The file's bytes in base64: downloaded to the cache (or the cached copy), or the mock file's. */
export async function fileBase64(file: Pick<FileRecord, 'id' | 'filename' | 'byteSize'>): Promise<string> {
  if (config.useMocks) {
    const bytes = mockFileBase64(file.id);
    if (!bytes) throw new Error('Mock data has no file to annotate here. Open Q4-roadmap.pdf or Investor-update.pptx.');
    return bytes;
  }
  if (file.byteSize > ANNOTATE_BYTES_MAX) throw new Error('This file is too big to annotate in the app. Annotate it on the web.');
  const local: File = await downloadDocument(file);
  return local.base64();
}

/** How long one read of a file's drawing serves every page's sync (the web's `DOCUMENT_FRESH_MS`). */
export const DOCUMENT_FRESH_MS = 10_000;

/**
 * The drawing API for one file's screen: every page's sync shares one read of the file's drawing (each page's
 * load starts with it), read again after `freshMs`, as the web's file client does. Opening it keeps what the open
 * answered; a read that finds no drawing yet is not kept.
 */
export function sharedDocumentReads(api: DrawApi, freshMs = DOCUMENT_FRESH_MS, now: () => number = Date.now): DrawApi {
  let cache: { key: string; at: number; value: Awaited<ReturnType<DrawApi['document']>> } | null = null;
  let reading: { key: string; promise: ReturnType<DrawApi['document']> } | null = null;
  return {
    ...api,
    document: (target) => {
      const key = `${target.kind}:${target.id}`;
      if (cache && cache.key === key && now() - cache.at < freshMs) return Promise.resolve(cache.value);
      if (reading && reading.key === key) return reading.promise;
      const promise = api.document(target).then(
        (value) => {
          if (reading?.promise === promise) reading = null;
          // No drawing yet is never kept: another device's first stroke would go unseen until it went stale.
          cache = value.document ? { key, at: now(), value } : null;
          return value;
        },
        (error: unknown) => {
          if (reading?.promise === promise) reading = null;
          throw error;
        },
      );
      reading = { key, promise };
      return promise;
    },
    open: async (target, pages) => {
      cache = null;
      const opened = await api.open(target, pages);
      // The pages that exist now: other pages' first reads find them without a second request.
      cache = { key: `${target.kind}:${target.id}`, at: now(), value: opened };
      return opened;
    },
  };
}

/** The drawing API a file's screen uses: the hub's, or mock mode's. */
export function fileDrawApi(): DrawApi {
  return sharedDocumentReads(config.useMocks ? mockFileDrawApi : liveDrawApi);
}
