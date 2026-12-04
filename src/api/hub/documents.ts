import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';
import { mockFileTexts, mockFiles } from '@/mocks/more';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * Files: the account's documents (Ensemble Files).
 * Server (ensemblework/ensemble, `apps/hub-api/src/routes/files.ts`):
 * `GET /api/documents` → `{ files, usage }` (every file, no paging),
 * `GET /api/documents/:id` → `{ file }`,
 * `GET /api/documents/:id/text?offset&limit` → `{ text, offset, total, nextOffset? }` (limit ≤ 20000),
 * `GET /api/documents/:id/original` → the file's bytes.
 *
 * Product rule: documents (PDF, Office, images) never open inside the app.
 * They download to the cache and open in Quick Look or the share sheet.
 * Markdown, text and code open the view-only sheet (`/file/[id]`).
 */

export const FileRecordSchema = z
  .object({
    id: z.string(),
    filename: z.string(),
    mediaType: z.string(),
    byteSize: z.number(),
    /** The extension, e.g. `pdf`, `md`. */
    format: z.string().catch(''),
    kind: z.string().catch('other'),
    textStatus: z.string().catch('none'),
    source: z.object({ app: z.string(), label: z.string() }).loose().nullable().catch(null),
    createdAt: z.string(),
    updatedAt: z.string().optional(),
  })
  .loose();
export type FileRecord = z.infer<typeof FileRecordSchema>;

const FileListSchema = z.object({ files: z.array(FileRecordSchema) }).loose();
const FileDetailSchema = z.object({ file: FileRecordSchema }).loose();
const TextPageSchema = z.object({ text: z.string(), offset: z.number(), total: z.number(), nextOffset: z.number().nullable().optional() }).loose();
export type TextPage = z.infer<typeof TextPageSchema>;

const JobFileSchema = z
  .object({
    /** `stored` (the copy sent when the run ended) or `live` (read from the computer now). */
    source: z.string(),
    file: z.object({ path: z.string(), size: z.number(), content: z.string().nullable(), binary: z.boolean(), truncated: z.boolean().optional() }).loose(),
  })
  .loose();
export type JobFile = z.infer<typeof JobFileSchema>['file'];

export const documentKeys = {
  all: ['documents'] as const,
  list: () => [...documentKeys.all, 'list'] as const,
  detail: (id: string) => [...documentKeys.all, 'detail', id] as const,
  text: (id: string) => [...documentKeys.all, 'text', id] as const,
  jobFile: (jobId: string, path: string) => [...documentKeys.all, 'job', jobId, path] as const,
};

export function useDocuments() {
  return useQuery({
    queryKey: documentKeys.list(),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockFiles) : apiFetch('/api/documents', { schema: FileListSchema, signal }).then((r) => r.files)),
  });
}

export function useDocument(id: string) {
  return useQuery({
    queryKey: documentKeys.detail(id),
    queryFn: ({ signal }) => {
      if (config.useMocks) {
        const file = mockFiles.find((f) => f.id === id);
        return file ? Promise.resolve(file) : Promise.reject(new Error('File not found.'));
      }
      return apiFetch(`/api/documents/${encodeURIComponent(id)}`, { schema: FileDetailSchema, signal }).then((r) => r.file);
    },
    // A new upload is still being read: check again until its text is ready.
    refetchInterval: (query) => (!config.useMocks && query.state.data?.textStatus === 'queued' ? 3_000 : false),
  });
}

const TEXT_PAGE = 20_000;

/** The file's text, a page (20 000 characters) at a time. Only once its text is ready. */
export function useDocumentText(id: string, ready: boolean) {
  return useInfiniteQuery({
    queryKey: documentKeys.text(id),
    enabled: ready,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      if (config.useMocks) {
        const text = mockFileTexts[id] ?? '';
        return Promise.resolve<TextPage>({ text, offset: 0, total: text.length, nextOffset: null });
      }
      return apiFetch(`/api/documents/${encodeURIComponent(id)}/text?offset=${pageParam}&limit=${TEXT_PAGE}`, { schema: TextPageSchema, signal });
    },
    getNextPageParam: (last) => (last.nextOffset != null && last.nextOffset > last.offset ? last.nextOffset : undefined),
  });
}

/**
 * A file an agent run left (the Agents thread's Markdown and code chips open
 * `/file/[jobId]?source=job&path=…`). Server: `GET /api/agent/jobs/:id/file?path=`
 * (`apps/hub-api/src/routes/job-files.ts`) → `{ source, file }`; text only,
 * `content` is null for a binary file. The Agents area has the same call as
 * `turnFileText` (`src/api/hub/threads.ts`); one can import the other once both are on main.
 */
export function useJobFile(jobId: string, path: string) {
  return useQuery({
    queryKey: documentKeys.jobFile(jobId, path),
    enabled: Boolean(jobId && path),
    queryFn: ({ signal }) => {
      if (config.useMocks) {
        const ext = /\.([^.]+)$/.exec(path)?.[1]?.toLowerCase();
        const content = mockFileTexts[ext === 'md' ? 'f-4' : ext === 'py' ? 'f-5' : 'f-6'] ?? '';
        return Promise.resolve<JobFile>({ path, size: content.length, content, binary: false, truncated: false });
      }
      return apiFetch(`/api/agent/jobs/${encodeURIComponent(jobId)}/file?path=${encodeURIComponent(path)}`, { schema: JobFileSchema, signal }).then((r) => r.file);
    },
  });
}

const CACHE_FOLDER = 'documents';

function cacheFolder(): Directory {
  return new Directory(Paths.cache, CACHE_FOLDER);
}

/** A name that is safe as one path segment. */
export function safeFileName(name: string): string {
  const clean = name.replace(/[/\\:*?"<>|\u0000-\u001f]/g, '_').trim();
  return clean.slice(-120) || 'file';
}

/**
 * Download a file's original into the phone's cache (reused while its size
 * matches). The key goes only in the request header.
 */
export async function downloadDocument(file: Pick<FileRecord, 'id' | 'filename' | 'byteSize'>): Promise<File> {
  if (config.useMocks) throw new Error('Mock data has no files to download.');
  const folder = cacheFolder();
  folder.create({ intermediates: true, idempotent: true });
  const target = new File(folder, `${file.id}-${safeFileName(file.filename)}`);
  if (target.exists && target.size === file.byteSize) return target;
  const token = useAuth.getState().token;
  try {
    return await File.downloadFileAsync(`${config.apiUrl}/api/documents/${encodeURIComponent(file.id)}/original`, target, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      idempotent: true,
    });
  } catch (error) {
    // The download error names the status; a revoked key signs the phone out, as for every other call.
    if (error instanceof Error && /\b401\b/.test(error.message)) void useAuth.getState().signOut();
    throw error;
  }
}

/** Forget downloaded files (on sign-out). */
export function clearDocumentCache(): void {
  try {
    const folder = cacheFolder();
    if (folder.exists) folder.delete();
  } catch {
    // Nothing cached, or the cache is already gone.
  }
}
