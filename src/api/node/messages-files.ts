import { File } from 'expo-file-system';
import { z } from 'zod';

import type { FileRecord } from '@/api/hub/documents';

import { useAuth } from '@/auth/auth-store';

import { apiFetch } from '../client';
import { config } from '../config';
import type { MessageFile } from './messages-schema';

/**
 * Files on Node messages. Attachments upload to the person's Files first
 * (`POST /api/documents`, base64 JSON), then ride on the message by id. A
 * file opens through the Files screen's native sheet (`fileRecordFrom`);
 * never an in-app document viewer. Photos show as thumbnails from
 * `GET /api/documents/:id/original` with the key in the header.
 * Server: `apps/hub-api/src/routes/files.ts`.
 */

/** At most this many files on one message (`MESSAGE_FILES_MAX` on the server). */
export const MAX_ATTACHMENTS = 8;

const UploadSchema = z
  .object({
    file: z.object({ id: z.string(), filename: z.string(), kind: z.string().optional(), byteSize: z.number().optional() }).loose(),
  })
  .loose();

export type PickedFile = { uri: string; name: string; mimeType?: string | null; size?: number | null; base64?: string | null };

/** A file kind from its name, as the server names kinds. */
export function kindFromName(name: string): string {
  const extension = name.split('.').pop()?.toLowerCase() ?? '';
  if (extension === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'heif'].includes(extension)) return 'image';
  if (['md', 'txt'].includes(extension)) return 'text';
  if (['doc', 'docx', 'odt', 'rtf'].includes(extension)) return 'document';
  if (['xls', 'xlsx', 'csv'].includes(extension)) return 'sheet';
  if (['ppt', 'pptx', 'key'].includes(extension)) return 'slides';
  return 'file';
}

/** Uploads one picked file to Files and returns it as a message file. */
export async function uploadAttachment(picked: PickedFile): Promise<MessageFile> {
  if (config.useMocks) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    return { id: `mock-file-${Date.now()}`, name: picked.name, kind: kindFromName(picked.name), size: picked.size ?? 0 };
  }
  const dataBase64 = picked.base64 ?? (await new File(picked.uri).base64());
  const response = await apiFetch('/api/documents', {
    method: 'POST',
    body: { filename: picked.name, mediaType: picked.mimeType || 'application/octet-stream', dataBase64 },
    schema: UploadSchema,
  });
  const file = response.file;
  return { id: file.id, name: file.filename, kind: file.kind ?? kindFromName(file.filename), size: file.byteSize ?? picked.size ?? 0 };
}

/** The original file's address, for an authorised download or an image thumbnail. */
export function originalUrl(fileId: string): string {
  return `${config.apiUrl}/api/documents/${encodeURIComponent(fileId)}/original`;
}

/** The bearer header the API wants, for downloads and image thumbnails. */
export function authHeaders(): Record<string, string> {
  const token = useAuth.getState().token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const MEDIA_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  md: 'text/markdown',
  txt: 'text/plain',
  csv: 'text/csv',
  json: 'application/json',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

/**
 * A message's file as a Files record, so it opens through the same native
 * sheet as the Files screen (`useOpenFile` in `src/screens/more/open-file.ts`):
 * Quick Look, Save to Files, Share; Markdown and code in the view-only sheet.
 */
export function fileRecordFrom(file: Pick<MessageFile, 'id' | 'name' | 'kind' | 'size'>): FileRecord {
  const format = file.name.includes('.') ? (file.name.split('.').pop() ?? '').toLowerCase() : '';
  return {
    id: file.id,
    filename: file.name,
    mediaType: MEDIA_TYPES[format] ?? 'application/octet-stream',
    byteSize: file.size,
    format,
    kind: file.kind,
    textStatus: 'none',
    source: null,
    createdAt: '',
  };
}
