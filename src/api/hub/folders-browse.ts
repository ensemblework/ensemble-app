import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockBrowse } from '@/mocks/assign';

import { config } from '../config';
import { codeKeys, codeRelay } from './code';
import { deviceKeys } from './devices';

/**
 * Browse the folders of a paired computer, as the web's folder picker does
 * (`apps/hub-web/components/code/folder-picker.tsx`), through the Code relay
 * (`POST /api/devices/:id/code`) to the computer's own Code API (`apps/hub-api/src/routes/code.ts`):
 * - `GET /api/code/browse?path=` → places (home, Desktop, projects, the workspace, the folders Code can
 *   use) and one folder's sub-folders. System folders, `/` and dot-folders never appear.
 * - `POST /api/code/browse/folder {parent, name, repo}` → a new folder (a git repository by default).
 * - `POST /api/code/folders/trust {path, repo, share?}` → a folder outside the workspace joins the folders
 *   Code can use (and, with `share`, the folders runs may work in: it answers with its `label`).
 * A computer on an older Ensemble answers "Update Ensemble on …" (409).
 */

const PlaceSchema = z.object({ kind: z.string(), name: z.string(), path: z.string() }).loose();
const EntrySchema = z.object({ name: z.string(), path: z.string(), repo: z.boolean().default(false), trusted: z.boolean().default(false) }).loose();
export const BrowseSchema = z
  .object({
    places: z.array(PlaceSchema).catch([]),
    folder: z
      .object({
        path: z.string(),
        name: z.string(),
        parent: z.string().nullable().default(null),
        entries: z.array(EntrySchema).catch([]),
        more: z.number().default(0),
        repo: z.boolean().default(false),
        trusted: z.boolean().default(false),
        /** Why this folder itself cannot be picked (too broad: home, a drive). */
        why: z.string().nullable().default(null),
      })
      .loose()
      .nullable()
      .default(null),
  })
  .loose();
export type Browse = z.infer<typeof BrowseSchema>;
export type BrowsePlace = Browse['places'][number];
export type BrowseEntry = NonNullable<Browse['folder']>['entries'][number];

export const browseKeys = {
  all: ['folders-browse'] as const,
  folder: (deviceId: string, path: string | null) => [...browseKeys.all, deviceId, path ?? ''] as const,
};

/** A folder on the computer (null: its places and their first folder). */
export function useBrowse(deviceId: string | null, path: string | null, enabled = true) {
  return useQuery({
    queryKey: browseKeys.folder(deviceId ?? '', path),
    enabled: enabled && Boolean(deviceId),
    retry: false,
    staleTime: 5_000,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }): Promise<Browse> =>
      config.useMocks ? Promise.resolve(BrowseSchema.parse(mockBrowse(path))) : codeRelay(deviceId!, { method: 'GET', path: '/api/code/browse', query: path ? { path } : {} }, BrowseSchema, signal),
  });
}

/** A computer on an older Ensemble cannot browse: offer the folders it already knows instead. */
export const tooOldToBrowse = (error: unknown) => error instanceof Error && /^Update Ensemble on /.test(error.message);

const MadeSchema = z.object({ path: z.string() }).loose();
const TrustedSchema = z.object({ path: z.string(), added: z.boolean().optional(), label: z.string().optional() }).loose();

/** Make a folder in the one shown (a git repository unless `repo` is false). */
export function useMakeFolder(deviceId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { parent: string; name: string; repo: boolean }) =>
      config.useMocks ? Promise.resolve({ path: `${input.parent}/${input.name}` }) : codeRelay(deviceId, { method: 'POST', path: '/api/code/browse/folder', body: input }, MadeSchema),
    onSuccess: (_made, input) => client.invalidateQueries({ queryKey: browseKeys.folder(deviceId, input.parent) }),
  });
}

/**
 * Use a folder: trusted first when it is outside the workspace (it joins the folders Code can use there),
 * made a repository when asked, and shared for runs with `share` (Assign's "A folder on …"), which
 * answers with the label runs name it by.
 */
export function useTrustFolder(deviceId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string; repo: boolean; share: boolean }) =>
      config.useMocks
        ? Promise.resolve({ path: input.path, added: true, label: input.share ? (input.path.split('/').filter(Boolean).pop() ?? input.path) : undefined })
        : codeRelay(deviceId, { method: 'POST', path: '/api/code/folders/trust', body: { path: input.path, repo: input.repo, ...(input.share ? { share: true } : {}) } }, TrustedSchema),
    onSuccess: async (_result, input) => {
      void client.invalidateQueries({ queryKey: codeKeys.allRepos() });
      if (input.share) await client.invalidateQueries({ queryKey: deviceKeys.all });
    },
  });
}

/** The path from the place that holds `path` down to it, as steps to tap (`crumbs` on the web). */
export function crumbs(path: string, places: readonly Pick<BrowsePlace, 'name' | 'path'>[]): { name: string; path: string }[] {
  const sep = path.includes('\\') && !path.includes('/') ? '\\' : '/';
  const within = places.filter((place) => path === place.path || path.startsWith(place.path.endsWith(sep) ? place.path : `${place.path}${sep}`));
  const base = [...within].sort((a, b) => b.path.length - a.path.length)[0];
  if (!base) return [{ name: path, path }];
  const rest = path.slice(base.path.length).split(sep).filter(Boolean);
  const steps = [{ name: base.name, path: base.path }];
  let at = base.path;
  for (const part of rest) {
    at = `${at.endsWith(sep) ? at : `${at}${sep}`}${part}`;
    steps.push({ name: part, path: at });
  }
  return steps;
}
