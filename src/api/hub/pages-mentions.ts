import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { mockMentionEntities } from '@/mocks/page-editor';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * What `@` in a page can mention: `GET /api/entities` (people, projects, repositories, tasks,
 * deliverables, skills, diagrams, plots and data files, files, pages, meeting notes), the list the
 * web's `@` menu reads (`apps/hub-web/lib/entities.ts`). Server: `apps/hub-api/src/routes/context.ts`.
 * Matching and ranking are in `src/screens/pages/page-suggestions.ts`.
 */

export const MentionEntitySchema = z
  .object({
    kind: z.string(),
    id: z.string(),
    label: z.string(),
    detail: z.string().catch(''),
    /** A plot tile or data file inside a plot space. */
    parentId: z.string().optional(),
    /** A plot space, which holds tiles. */
    isSpace: z.boolean().optional(),
  })
  .loose();
export type MentionEntity = z.infer<typeof MentionEntitySchema>;

const EntityListSchema = z.object({ entities: z.array(MentionEntitySchema) }).loose();

export const mentionKeys = { entities: ['entities'] as const };

/** Loaded when `@` is first typed, kept for a minute (as on the web). */
export function useMentionEntities(enabled: boolean) {
  return useQuery({
    queryKey: mentionKeys.entities,
    enabled,
    staleTime: 60_000,
    queryFn: ({ signal }) =>
      config.useMocks ? Promise.resolve(mockMentionEntities) : apiFetch('/api/entities', { schema: EntityListSchema, signal }).then((r) => r.entities),
  });
}
