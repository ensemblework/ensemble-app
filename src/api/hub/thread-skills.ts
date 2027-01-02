import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { mockEnsembleSkills, mockOwnerSkills } from '@/mocks/skills';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';

/**
 * The skills a Code thread's Skills choice is about (ensemble #672). Server (ensemblework/ensemble
 * `apps/hub-api/src/routes/skills.ts`):
 * - `GET /api/skills/ensemble` → `{skills}`: Ensemble's own skills for agents, read-only (the repository's
 *   `skills/<name>/SKILL.md`). 404 when the space has the Skills module off: no Skills choice then.
 * - `GET /api/skills?view=list` → `{skills}`: the owner's skills, without their bodies.
 * The choice itself goes on each turn as `threadSkills` (`threads.ts`, `assign-rules.ts`).
 */

export const EnsembleSkillSchema = z
  .object({
    name: z.string(),
    description: z.string().catch(''),
    license: z.string().catch(''),
    body: z.string().catch(''),
    references: z.array(z.string()).catch([]),
  })
  .loose();
export type EnsembleSkill = z.infer<typeof EnsembleSkillSchema>;

export const OwnerSkillSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    description: z.string().nullish(),
    enabled: z.boolean().catch(true),
  })
  .loose();
export type OwnerSkill = z.infer<typeof OwnerSkillSchema>;

const EnsembleSkillsSchema = z.object({ skills: z.array(EnsembleSkillSchema).catch([]) }).loose();
const OwnerSkillsSchema = z.object({ skills: z.array(OwnerSkillSchema).catch([]) }).loose();

export const skillKeys = {
  all: ['skills'] as const,
  ensemble: () => [...skillKeys.all, 'ensemble'] as const,
  mine: () => [...skillKeys.all, 'list'] as const,
};

/** Ensemble's own skills for agents; null when this space has no Skills module (nothing to choose then). */
export function useEnsembleSkills(enabled = true) {
  return useQuery({
    queryKey: skillKeys.ensemble(),
    enabled,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async ({ signal }): Promise<EnsembleSkill[] | null> => {
      if (config.useMocks) return mockEnsembleSkills;
      try {
        return (await apiFetch('/api/skills/ensemble', { schema: EnsembleSkillsSchema, signal })).skills;
      } catch (error) {
        if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return null;
        throw error;
      }
    },
  });
}

/** The owner's skills that are on, for the "Your skills" list. */
export function useOwnerSkills(enabled = true) {
  return useQuery({
    queryKey: skillKeys.mine(),
    enabled,
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<OwnerSkill[]> => {
      const rows = config.useMocks ? mockOwnerSkills : (await apiFetch('/api/skills?view=list', { schema: OwnerSkillsSchema, signal })).skills;
      return rows.filter((skill) => skill.enabled);
    },
  });
}
