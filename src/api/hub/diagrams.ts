import { useQuery } from '@tanstack/react-query';
import { fetch } from 'expo/fetch';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';
import { mockDiagram, mockDiagramSvg, mockProjectDiagrams } from '@/mocks/diagrams';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';

/**
 * Block diagrams, as the web's diagram editor shows them: the app shows a diagram's picture as the hub draws it
 * (the editor's layout, in the app's dark theme) and writes ink on it with the pen. Server, in
 * ensemblework/ensemble: `apps/hub-api/src/routes/diagrams.ts` (`GET /api/diagrams/:id`, `GET
 * /api/diagrams/:id/svg`, `GET /api/diagrams/links`). The picture's `ink=0&boxes=1` (hub #579) leaves the ink out
 * and marks each block's box, so the app draws the ink itself and hangs it on blocks. Live: ink changes come
 * through the diagram's drawing (`drawing.changed`); the diagram's own text is edited on the web.
 */

/** `GET /api/diagrams/:id` (`{ diagram }`): what the screen reads of a diagram. */
export const DiagramSchema = z.object({ id: z.string(), title: z.string(), version: z.number(), updatedAt: z.string() }).loose();
export type Diagram = z.infer<typeof DiagramSchema>;

/** A row of `GET /api/diagrams/links`: a diagram linked to a project (or a task, a page…). */
export const DiagramLinkSchema = z
  .object({
    id: z.string(),
    diagram: z.object({ id: z.string(), title: z.string(), updatedAt: z.string() }).loose(),
  })
  .loose();
export type DiagramLink = z.infer<typeof DiagramLinkSchema>;

export const diagramKeys = {
  all: ['diagrams'] as const,
  detail: (id: string) => [...diagramKeys.all, id] as const,
  picture: (id: string, ink: boolean) => [...diagramKeys.all, id, 'picture', ink ? 'ink' : 'no-ink'] as const,
  linked: (kind: 'project', id: string) => [...diagramKeys.all, 'linked', kind, id] as const,
};

export function useDiagram(id: string) {
  return useQuery({
    queryKey: diagramKeys.detail(id),
    queryFn: ({ signal }) =>
      config.useMocks
        ? Promise.resolve(mockDiagram)
        : apiFetch(`/api/diagrams/${encodeURIComponent(id)}`, { schema: z.object({ diagram: DiagramSchema }).loose(), signal }).then((answer) => answer.diagram),
  });
}

/** The query string of the picture the app shows: dark, no title (the header has it), and for the pen without ink. */
export function picturePath(id: string, ink: boolean): string {
  return `/api/diagrams/${encodeURIComponent(id)}/svg?theme=dark&title=0${ink ? '' : '&ink=0&boxes=1'}`;
}

/**
 * The diagram's picture (SVG markup). `ink`: with its ink drawn in (shown when the app does not draw ink: the drawings
 * module is off); without it, the app draws the ink live over it, hung on the blocks the picture marks.
 */
export function useDiagramPicture(id: string, ink: boolean, version: number | undefined) {
  return useQuery({
    // A new version of the diagram (its text changed on the web) draws a new picture.
    queryKey: [...diagramKeys.picture(id, ink), version ?? 0],
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockDiagramSvg) : fetchPicture(picturePath(id, ink), signal)),
    enabled: version !== undefined,
    staleTime: 60_000,
  });
}

/** The diagrams linked to a project (its page lists them, as the web's project page does). */
export function useProjectDiagrams(projectId: string, enabled = true) {
  return useQuery({
    queryKey: diagramKeys.linked('project', projectId),
    queryFn: ({ signal }) =>
      config.useMocks
        ? Promise.resolve(projectId === 'pr-phone' ? mockProjectDiagrams : [])
        : apiFetch(`/api/diagrams/links?targetKind=project&targetId=${encodeURIComponent(projectId)}`, { schema: z.object({ links: z.array(DiagramLinkSchema) }).loose(), signal }).then(
            (answer) => answer.links,
          ),
    enabled,
  });
}

/**
 * The picture is SVG, not JSON: read as text with the signed-in key, as `apiFetch` reads JSON (it stays in
 * src/api, the only place that calls the API).
 */
async function fetchPicture(path: string, signal?: AbortSignal): Promise<string> {
  const token = useAuth.getState().token;
  const headers: Record<string, string> = { Accept: 'image/svg+xml' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${config.apiUrl}${path}`, { headers, signal });
  if (response.status === 401) useAuth.getState().signOut();
  const text = await response.text();
  if (!response.ok) {
    let error: { error?: string; code?: string } = {};
    try {
      error = JSON.parse(text) as typeof error;
    } catch {
      // Not JSON: the status says enough.
    }
    throw new ApiError(response.status, error.error ?? `Request failed (${response.status})`, error.code);
  }
  if (!text.trimStart().startsWith('<')) throw new ApiError(502, "The diagram's picture didn't come back.");
  return text;
}
