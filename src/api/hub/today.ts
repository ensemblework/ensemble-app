import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';
import { mockBrief, mockTodayStore } from '@/mocks/today';

import { apiFetch } from '../client';
import { config } from '../config';
import { taskKeys, type Task } from './pages-task';
import { shellKeys } from './shell';
import { calendarDay, deviceTimeZone } from './today-view';

export { deviceTimeZone };

/**
 * Today: the day's tasks, and the morning brief.
 * Server: `GET /api/today/home` and `GET /api/brief/today` in
 * `apps/hub-api/src/routes/views.ts` and `src/routines/service.ts`.
 * Home requires `from` and `to` (ISO). It returns every task and the open
 * reminders; the screen derives the glance, triage and the week in
 * `today-view.ts`. Triage moves a proposal with `PATCH /api/tasks/:id`
 * (`routes/tasks.ts`), as the web's proposals inbox does; "Pin to Today"
 * sets the same route's `todayFocus`, as the web's task page does.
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
    /** `node:` and `code:` rows are internal and stay off the board. `assistant:<conversationId>` came from a chat or routine. */
    sourceRef: z.string(),
    /** Where a proposal came from: `meeting`, `email`, `slack`, `github`, `manual`… */
    sourceKind: z.string().optional(),
    createdBy: z.string().optional(),
    /** A request from an Ensemble Node room: accepted or declined there, not triaged here. */
    peerRequestId: z.string().nullable().optional(),
    completedAt: z.string().nullable().optional(),
    createdAt: z.string().optional(),
  })
  .loose();
export type TodayTask = z.infer<typeof TodayTaskSchema>;

/** A private reminder (`private_reminders`): `dueDate` is `YYYY-MM-DD` and `dueTime` `HH:mm` in `timeZone`. */
export const TodayReminderSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    dueDate: z.string(),
    dueTime: z.string().nullable(),
    timeZone: z.string(),
  })
  .loose();
export type TodayReminder = z.infer<typeof TodayReminderSchema>;

export const TodayHomeSchema = z
  .object({
    tasks: z.array(TodayTaskSchema),
    reminders: z.array(TodayReminderSchema).optional(),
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
    /** The brief's conversation: its proposals carry `sourceRef` `assistant:<conversationId>`. */
    conversationId: z.string().nullable().optional(),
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
    // Mock mode: the fixture with this session's pins.
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockTodayStore.home()) : fetchTodayHome(signal)),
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

export type TriageAction = 'add' | 'later';

/** "Later" puts a proposal off until 09:00 tomorrow, as the web's proposals inbox does. */
export function laterUntil(now = new Date()): string {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  return tomorrow.toISOString();
}

function triagePatch(action: TriageAction): Partial<TodayTask> {
  return action === 'add' ? { owner: 'me', status: 'todo' } : { snoozedUntil: laterUntil() };
}

const triageKey = ['triage'] as const;

/**
 * Triage on Today: Add to board (`owner: me`, `status: todo`) or Later. The
 * card leaves at once; a failure puts back that task only. Today is read again
 * once the last move in flight has settled.
 */
export function useTriage() {
  const client = useQueryClient();
  return useMutation<unknown, Error, { id: string; action: TriageAction }, { previous: [readonly unknown[], TodayHome | undefined][] }>({
    mutationKey: triageKey,
    mutationFn: ({ id, action }) =>
      config.useMocks ? Promise.resolve({}) : apiFetch(`/api/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: triagePatch(action) }),
    onMutate: async ({ id, action }) => {
      await client.cancelQueries({ queryKey: [...todayKeys.all, 'home'] });
      const previous = client.getQueriesData<TodayHome>({ queryKey: [...todayKeys.all, 'home'] });
      const patch = triagePatch(action);
      for (const [key, home] of previous) {
        if (home) client.setQueryData<TodayHome>(key, { ...home, tasks: home.tasks.map((task) => (task.id === id ? { ...task, ...patch } : task)) });
      }
      return { previous };
    },
    onError: (_error, { id }, context) => {
      for (const [key, before] of context?.previous ?? []) {
        const old = before?.tasks.find((task) => task.id === id);
        if (!old) continue;
        client.setQueryData<TodayHome>(key, (home) => (home ? { ...home, tasks: home.tasks.map((task) => (task.id === id ? old : task)) } : home));
      }
    },
    onSettled: () => {
      if (config.useMocks || client.isMutating({ mutationKey: triageKey }) > 1) return;
      void client.invalidateQueries({ queryKey: todayKeys.all });
      void client.invalidateQueries({ queryKey: shellKeys.all });
    },
  });
}

type PinContext = { previous: [readonly unknown[], TodayHome | undefined][]; task: Task | undefined };

/**
 * Pin a task to Today (`todayFocus: "keep"`) or unpin it (`"auto"`), from Today's "Pin to Today"
 * or a task's page, as the web's "Pin to Today" / "Unpin from Today" does. Today's tiles and the
 * page's menu change at once and go back if the server refuses.
 */
export function usePinToday() {
  const client = useQueryClient();
  return useMutation<unknown, Error, { id: string; pinned: boolean }, PinContext>({
    mutationFn: ({ id, pinned }) => {
      const todayFocus = pinned ? 'keep' : 'auto';
      if (config.useMocks) {
        mockTodayStore.setFocus(id, todayFocus);
        return Promise.resolve({});
      }
      return apiFetch(`/api/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: { todayFocus } });
    },
    onMutate: async ({ id, pinned }) => {
      const todayFocus = pinned ? 'keep' : 'auto';
      await client.cancelQueries({ queryKey: [...todayKeys.all, 'home'] });
      await client.cancelQueries({ queryKey: taskKeys.detail(id), exact: true });
      const previous = client.getQueriesData<TodayHome>({ queryKey: [...todayKeys.all, 'home'] });
      for (const [key, home] of previous) {
        if (home) client.setQueryData<TodayHome>(key, { ...home, tasks: home.tasks.map((task) => (task.id === id ? { ...task, todayFocus } : task)) });
      }
      const task = client.getQueryData<Task>(taskKeys.detail(id));
      if (task) client.setQueryData<Task>(taskKeys.detail(id), { ...task, todayFocus });
      return { previous, task };
    },
    onError: (_error, { id }, context) => {
      for (const [key, before] of context?.previous ?? []) {
        const old = before?.tasks.find((task) => task.id === id);
        if (old) client.setQueryData<TodayHome>(key, (home) => (home ? { ...home, tasks: home.tasks.map((task) => (task.id === id ? old : task)) } : home));
      }
      if (context?.task) client.setQueryData<Task>(taskKeys.detail(id), context.task);
    },
    onSettled: (_result, _error, { id }) => {
      if (config.useMocks) return;
      void client.invalidateQueries({ queryKey: [...todayKeys.all, 'home'] });
      void client.invalidateQueries({ queryKey: taskKeys.detail(id), exact: true });
    },
  });
}
