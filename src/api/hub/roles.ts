import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockRoles } from '@/mocks/roles';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';
import type { Role, TeamChoice } from './roles-model';
import { threadKeys } from './threads';

/**
 * Agent roles for a thread's team. Server (ensemblework/ensemble `apps/hub-api/src`):
 * - `GET /api/roles` (`routes/roles.ts`) → `{roles}`: the space's roles, the lead's first, each with its
 *   skills. The Skills module off answers 404: no roles, so no Team here.
 * - `PATCH /api/agent/projects/:id {team}` (`routes/code-projects.ts`): the team a project's new threads
 *   start with, as the web keeps it once a thread's team changes.
 * - `POST /api/agent/threads/:id/team/stop` (`routes/code-threads.ts`): the lead's roles at work stop, the
 *   lead does not.
 * A turn carries its team as `team` on `POST /api/agent/assign` and on a steer (`threads.ts`).
 *
 * Roles and their skills are made and changed on the web or the desktop app only.
 */

const SkillSchema = z.object({ id: z.string(), name: z.string(), kind: z.string().optional(), enabled: z.boolean().optional() }).loose();

export const RoleSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    summary: z.string().catch(''),
    instructions: z.string().catch(''),
    skills: z.array(SkillSchema).catch([]),
    agent: z.string().nullable().catch(null),
    model: z.string().nullable().catch(null),
    effort: z.string().nullable().catch(null),
    mode: z.enum(['always', 'prefer']).catch('prefer'),
    canEdit: z.boolean().catch(true),
    leads: z.boolean().catch(false),
    threadsThisWeek: z.number().optional(),
  })
  .loose();

const RolesSchema = z.object({ roles: z.array(RoleSchema).catch([]) }).loose();

export const TeamChoiceSchema = z.object({ on: z.boolean(), roleIds: z.array(z.string()) }).loose();

export const roleKeys = {
  all: ['roles'] as const,
  list: () => [...roleKeys.all, 'list'] as const,
};

/** The space's roles, in the person's order (the lead's first). Empty when the space has the Skills module off. */
export function useRoles(enabled = true) {
  return useQuery({
    queryKey: roleKeys.list(),
    enabled,
    staleTime: 30_000,
    queryFn: async ({ signal }): Promise<Role[]> => {
      if (config.useMocks) return mockRoles;
      try {
        return (await apiFetch('/api/roles', { schema: RolesSchema, signal })).roles;
      } catch (error) {
        // No Skills module in this space (404), or a key that may not read roles (403): no team to choose.
        if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return [];
        throw error;
      }
    },
  });
}

/** Keep a team as the one a project's new threads start with (the web does this when a thread's team changes). */
export function useSetProjectTeam() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ projectId, team }: { projectId: string; team: TeamChoice | null }) =>
      config.useMocks ? Promise.resolve(undefined) : apiFetch(`/api/agent/projects/${encodeURIComponent(projectId)}`, { method: 'PATCH', body: { team } }),
    onSettled: () => {
      if (!config.useMocks) void client.invalidateQueries({ queryKey: threadKeys.projects() });
    },
  });
}

/** Stop the roles of a thread's team that are at work. The lead's own turn goes on. */
export function useStopTeam(threadId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => (config.useMocks ? Promise.resolve(undefined) : apiFetch(`/api/agent/threads/${encodeURIComponent(threadId)}/team/stop`, { method: 'POST', body: {} })),
    onSettled: () => {
      if (config.useMocks) return;
      void client.invalidateQueries({ queryKey: threadKeys.detail(threadId) });
      void client.invalidateQueries({ queryKey: threadKeys.list() });
    },
  });
}
