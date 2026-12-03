import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';
import { mockBrief, mockTodayHome } from '@/mocks/today';

import { apiFetch } from '../client';
import { config } from '../config';
import { calendarDay } from './today-view';

/**
 * Today: the day's tasks, and the morning brief.
 * Server: `GET /api/today/home` and `GET /api/brief/today` in
 * `apps/hub-api/src/routes/views.ts` and `src/routines/service.ts`.
 * Home requires `from` and `to` (ISO). It returns every task; the screen
 * derives the glance in `today-view.ts`.
 */

export const TodayTaskSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    status: z.string(),
    due: z.string().nullable(),
    priority: z.string(),
    owner: z.string(),
    todayFocus: z.string(),
    taskType: z.string().nullable(),
    snoozedUntil: z.string().nullable(),
    /** `node:` and `code:` rows are internal and stay off the board. */
    sourceRef: z.string(),
  })
  .loose();
export type TodayTask = z.infer<typeof TodayTaskSchema>;

export const TodayHomeSchema = z
  .object({
    tasks: z.array(TodayTaskSchema),
    timezone: z.string(),
  })
  .loose();
export type TodayHome = z.infer<typeof TodayHomeSchema>;

const RoutineSchema = z
  .object({
    id: z.string(),
    when: z.string(),
    cron: z.string(),
    status: z.string(),
  })
  .loose();

export const MorningBriefSchema = z
  .object({
    routine: RoutineSchema.nullable(),
    enabled: z.boolean(),
    brief: z.string().nullable(),
  })
  .loose();
export type MorningBrief = z.infer<typeof MorningBriefSchema>;

export const todayKeys = {
  all: ['today'] as const,
  home: (day: string) => ['today', 'home', day] as const,
  brief: ['today', 'brief'] as const,
};

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** The query `GET /api/today/home` requires. The window is this local day. */
export function todayQuery(now = new Date()): { from: string; to: string; tz: string; day: string } {
  const tz = deviceTimeZone();
  const day = calendarDay(now, tz);
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { from: start.toISOString(), to: end.toISOString(), tz, day };
}

export function fetchTodayHome(signal?: AbortSignal) {
  const { from, to, tz } = todayQuery();
  const query = new URLSearchParams({ from, to, tz });
  return apiFetch(`/api/today/home?${query}`, { schema: TodayHomeSchema, signal });
}

export function fetchMorningBrief(signal?: AbortSignal) {
  return apiFetch('/api/brief/today', { schema: MorningBriefSchema, signal });
}

export function useTodayHome() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  const day = calendarDay(new Date(), deviceTimeZone());
  return useQuery({
    queryKey: todayKeys.home(day),
    enabled: config.useMocks || signedIn,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockTodayHome) : fetchTodayHome(signal)),
  });
}

export function useMorningBrief() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  return useQuery({
    queryKey: todayKeys.brief,
    enabled: config.useMocks || signedIn,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockBrief) : fetchMorningBrief(signal)),
  });
}
