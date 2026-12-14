import { useQuery } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';

import { apiFetch } from '../client';
import { config } from '../config';
import { safeFileName } from '../hub/documents';
import { mockNodeStore } from './nodes-mock';

/**
 * A node's captures: the screenshots and videos it took on the person's
 * computers (the web's Captures, `GET /api/node/evidence?nodeId=`), newest
 * first. One that may show something private is held until it is checked on
 * its card in the chat; one kept on the computer (upload off there) is listed
 * but cannot be opened. The rest open through the system, never in the app
 * (product rule 2): the file downloads to the cache, then Quick Look or Share.
 * Server: `apps/hub-api/src/evidence/routes.ts`.
 */

export const CaptureSchema = z
  .object({
    id: z.string(),
    kind: z.string().nullish(),
    name: z.string().nullish(),
    mime: z.string().nullish(),
    size: z.number().nullish(),
    caption: z.string().nullish(),
    createdAt: z.string().nullish(),
    held: z.boolean().optional(),
    holdReason: z.string().nullish(),
    local: z.boolean().optional(),
    /** A video's still picture, its own evidence id. */
    poster: z.string().nullish(),
    durationMs: z.number().nullish(),
  })
  .loose();
export type NodeCapture = z.infer<typeof CaptureSchema>;

const CapturesSchema = z.object({ evidence: z.array(CaptureSchema) }).loose();

export const captureKeys = { node: (nodeId: string) => ['node-captures', nodeId] as const };

export function useNodeCaptures(nodeId: string) {
  return useQuery({
    queryKey: captureKeys.node(nodeId),
    enabled: Boolean(nodeId),
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const rows = config.useMocks ? mockNodeStore.captures(nodeId) : (await apiFetch(`/api/node/evidence?nodeId=${encodeURIComponent(nodeId)}`, { schema: CapturesSchema, signal })).evidence;
      // The server lists the oldest first.
      return [...rows].reverse();
    },
  });
}

/** Pictures shown as a picture: none of these can run script (the web's list; not SVG). */
const IMAGES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp', 'image/avif', 'image/bmp']);
const IMAGE_NAME = /\.(png|jpe?g|gif|webp|avif|bmp)$/i;
const VIDEO_NAME = /\.(mp4|webm|mov)$/i;

/** How a capture shows: a picture, a video, or a file. */
export function captureShow(capture: Pick<NodeCapture, 'mime' | 'name'>): 'image' | 'video' | 'file' {
  const mime = (capture.mime ?? '').split(';')[0]!.trim().toLowerCase();
  if (IMAGES.has(mime)) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime) return 'file';
  if (IMAGE_NAME.test(capture.name ?? '')) return 'image';
  if (VIDEO_NAME.test(capture.name ?? '')) return 'video';
  return 'file';
}

/** Why a capture cannot be opened here: held for a check in its chat, or kept on the computer. */
export function captureKept(capture: Pick<NodeCapture, 'held' | 'local'>): 'held' | 'local' | null {
  return capture.held ? 'held' : capture.local ? 'local' : null;
}

/** "0:07", "12:30": a video's length. */
export function durationLabel(ms: number | null | undefined): string | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return null;
  const total = Math.max(1, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, '0')}`;
}

/** The picture of a capture, for a thumbnail: its own bytes, or a video's poster. Null when there is none to show. */
export function captureThumbnail(capture: NodeCapture): { uri: string; headers: Record<string, string> } | null {
  if (config.useMocks || captureKept(capture)) return null;
  const show = captureShow(capture);
  const id = show === 'image' ? capture.id : show === 'video' ? capture.poster : null;
  if (!id) return null;
  const token = useAuth.getState().token;
  return { uri: `${config.apiUrl}/api/node/evidence/${encodeURIComponent(id)}`, headers: token ? { Authorization: `Bearer ${token}` } : {} };
}

/** Download a capture into the phone's cache (reused while it is there), to open through the system. */
export async function downloadCapture(capture: NodeCapture): Promise<File> {
  if (config.useMocks) throw new Error('Mock data has no files to open.');
  const folder = new Directory(Paths.cache, 'captures');
  folder.create({ intermediates: true, idempotent: true });
  const target = new File(folder, `${capture.id}-${safeFileName(capture.name ?? 'capture')}`);
  if (target.exists && (!capture.size || target.size === capture.size)) return target;
  const token = useAuth.getState().token;
  try {
    return await File.downloadFileAsync(`${config.apiUrl}/api/node/evidence/${encodeURIComponent(capture.id)}`, target, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      idempotent: true,
    });
  } catch (error) {
    if (error instanceof Error && /\b401\b/.test(error.message)) void useAuth.getState().signOut();
    throw error;
  }
}
