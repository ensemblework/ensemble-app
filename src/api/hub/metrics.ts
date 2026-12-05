import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { mockCredits, mockUsage } from '@/mocks/more';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * Metrics: each agent's plan limits and usage, and one small chart.
 * Server (ensemblework/ensemble):
 * `GET /api/subscriptions/usage` (`subscriptions/routes.ts`, `usage-view.ts`)
 * → `{ plans, computers }`, read from online computers only;
 * `GET /api/metrics/summary?days=` (`routes/runs.ts`) → `{ days: [{ day, credits, estimatedUsd }] }`.
 */

const WindowSchema = z
  .object({
    id: z.string(),
    label: z.string(),
    usedPercent: z.number(),
    resetsAt: z.string().optional(),
    kind: z.string(),
    /** The counts a vendor reports with the window ("156 of 300 premium requests"). */
    used: z.number().nullable().optional(),
    limit: z.number().nullable().optional(),
    unit: z.string().nullable().optional(),
  })
  .loose();
export type UsageWindow = z.infer<typeof WindowSchema>;

export const PlanUsageSchema = z
  .object({
    /** Provider id: `claude`, `codex`, `cursor`, `copilot`, `gemini`… */
    agent: z.string(),
    /** "Codex", "Claude Code". */
    label: z.string(),
    plan: z.string().nullable(),
    computer: z.object({ id: z.string(), name: z.string() }).loose().nullable().optional(),
    checkedAt: z.string().nullable().optional(),
    windows: z.array(WindowSchema),
    /** Why there are no windows. */
    note: z.string().nullable().optional(),
    /** The vendor's own usage page, for a plan that reports no windows. */
    usagePage: z.string().nullable().optional(),
  })
  .loose();
export type PlanUsage = z.infer<typeof PlanUsageSchema>;

const UsageSchema = z
  .object({
    plans: z.array(PlanUsageSchema),
    computers: z.array(z.object({ id: z.string(), name: z.string() }).loose()).catch([]),
  })
  .loose();
export type Usage = z.infer<typeof UsageSchema>;

const DaySchema = z.object({ day: z.string(), credits: z.number().nullable(), estimatedUsd: z.number().nullable().optional() }).loose();
export type MetricsDay = z.infer<typeof DaySchema>;
const SummarySchema = z.object({ days: z.array(DaySchema) }).loose();

export const metricsKeys = {
  all: ['metrics'] as const,
  usage: () => [...metricsKeys.all, 'usage'] as const,
  days: (days: number) => [...metricsKeys.all, 'days', days] as const,
};

export function useUsage() {
  return useQuery({
    queryKey: metricsKeys.usage(),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockUsage) : apiFetch('/api/subscriptions/usage', { schema: UsageSchema, signal })),
  });
}

/** Credits per day for the last `days` days, oldest first, in the phone's time zone. */
export function useCreditsPerDay(days = 7) {
  return useQuery({
    queryKey: metricsKeys.days(days),
    queryFn: ({ signal }) => {
      if (config.useMocks) return Promise.resolve(mockCredits);
      const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
      return apiFetch(`/api/metrics/summary?days=${days}&tz=${tz}`, { schema: SummarySchema, signal }).then((r) => r.days);
    },
  });
}
