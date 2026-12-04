import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { mockRecap } from '@/mocks/more';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * Weekly recap (optional in v1). Server (ensemblework/ensemble):
 * `GET /api/recap/week?date=YYYY-MM-DD` (`routes/cowork.ts`, built in
 * `cowork/service.ts`). The server has no week number, PR count or shipped
 * PR list: the screen shows the week number from `start`, and what was done.
 */

const LinkSchema = z.object({ title: z.string(), href: z.string().optional(), detail: z.string().nullable().optional() }).loose();
export type RecapLink = z.infer<typeof LinkSchema>;

export const RecapSchema = z
  .object({
    /** "1 Dec – 7 Dec". */
    label: z.string(),
    start: z.string(),
    end: z.string(),
    narrative: z.string(),
    markdown: z.string().catch(''),
    done: z.array(LinkSchema).catch([]),
    stats: z
      .object({
        completed: z.number(),
        completedByAgents: z.number().catch(0),
        agentRuns: z.number().catch(0),
        agentSucceeded: z.number().catch(0),
      })
      .loose(),
    ahead: z
      .object({ dueNextWeek: z.array(LinkSchema.extend({ due: z.string().nullable().optional() })).catch([]) })
      .loose()
      .catch({ dueNextWeek: [] }),
  })
  .loose();
export type Recap = z.infer<typeof RecapSchema>;

export const recapKeys = {
  all: ['recap'] as const,
  week: (date?: string) => [...recapKeys.all, 'week', date ?? 'current'] as const,
};

export function useWeeklyRecap(date?: string) {
  return useQuery({
    queryKey: recapKeys.week(date),
    queryFn: ({ signal }) =>
      config.useMocks
        ? Promise.resolve(mockRecap)
        : apiFetch(`/api/recap/week${date ? `?date=${encodeURIComponent(date)}` : ''}`, { schema: RecapSchema, signal }),
  });
}

/** ISO week number (Monday weeks) of a `YYYY-MM-DD` or ISO date, for "Week 49". */
export function isoWeek(dateText: string): number {
  const date = new Date(`${dateText.slice(0, 10)}T12:00:00Z`);
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

/** The tiles under the summary: three counts the server has. */
export function recapTiles(recap: Recap): { value: string; label: string }[] {
  return [
    { value: String(recap.stats.completed), label: 'Tasks done' },
    { value: String(recap.stats.completedByAgents), label: 'By agents' },
    { value: String(recap.stats.agentRuns), label: 'Agent runs' },
  ];
}
