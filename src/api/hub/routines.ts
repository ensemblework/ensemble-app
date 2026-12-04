import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockRoutines } from '@/mocks/more';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * Routines: instructions the assistant runs on a schedule.
 * Server (ensemblework/ensemble, `apps/hub-api/src/routes/routines.ts`,
 * `routines/service.ts` `RoutineView`):
 * `GET /api/routines` → `{ routines, enabled, timezone }` (there is no
 * `GET /api/routines/:id`: the detail screen reads the list),
 * `PATCH /api/routines/:id {status}` → `{ routine }`,
 * `POST /api/routines/:id/run` → 202 `{ routine }` (409 when routines are off
 * or it is already running).
 *
 * A routine's writes waiting for Apply come from the Needs me Apply queue
 * (`useApplyQueue` / `useApply` in `decisions-apply.ts`, Today + Needs me area).
 */

/** Routines an account may have (`ROUTINE_LIMIT` in the server; not in the response). */
export const ROUTINE_LIMIT = 50;

export const RoutineSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    instruction: z.string(),
    /** Human text from the server, e.g. "Every day at 08:00". */
    when: z.string(),
    timezone: z.string(),
    status: z.enum(['active', 'paused']).catch('active'),
    nextRunAt: z.string().nullable(),
    lastRunAt: z.string().nullable(),
    lastStatus: z.enum(['running', 'ok', 'failed']).nullable().catch(null),
    lastSummary: z.string().nullable(),
    conversationId: z.string().nullable(),
    runCount: z.number().optional(),
  })
  .loose();
export type Routine = z.infer<typeof RoutineSchema>;

const RoutineListSchema = z.object({ routines: z.array(RoutineSchema), enabled: z.boolean(), timezone: z.string() }).loose();
export type RoutineList = z.infer<typeof RoutineListSchema>;

const RoutineResultSchema = z.object({ routine: RoutineSchema }).loose();

export const routineKeys = {
  all: ['routines'] as const,
  list: () => [...routineKeys.all, 'list'] as const,
};

export function useRoutines() {
  return useQuery({
    queryKey: routineKeys.list(),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockRoutines) : apiFetch('/api/routines', { schema: RoutineListSchema, signal })),
  });
}

/** One routine, read from the list (the server has no detail route). */
export function useRoutine(id: string) {
  const list = useRoutines();
  return { ...list, routine: list.data?.routines.find((routine) => routine.id === id) ?? null };
}

/** Put a routine on or off (the switch on the list, pause on the detail). */
export function useSetRoutineStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: Routine['status'] }) =>
      config.useMocks
        ? Promise.resolve({ routine: Object.assign(requireMock(id), { status }) })
        : apiFetch(`/api/routines/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status }, schema: RoutineResultSchema }),
    // A simple toggle: show the new state at once, put it back if the save fails.
    onMutate: async ({ id, status }) => {
      await client.cancelQueries({ queryKey: routineKeys.list() });
      const before = client.getQueryData<RoutineList>(routineKeys.list());
      if (before) client.setQueryData<RoutineList>(routineKeys.list(), { ...before, routines: before.routines.map((r) => (r.id === id ? { ...r, status } : r)) });
      return { before };
    },
    onError: (_error, _input, context) => {
      if (context?.before) client.setQueryData(routineKeys.list(), context.before);
    },
    onSettled: () => client.invalidateQueries({ queryKey: routineKeys.list() }),
  });
}

export function useRunRoutine() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: string }) =>
      config.useMocks
        ? Promise.resolve({ routine: Object.assign(requireMock(id), { lastStatus: 'ok' as const, lastRunAt: new Date().toISOString() }) })
        : apiFetch(`/api/routines/${encodeURIComponent(id)}/run`, { method: 'POST', body: {}, schema: RoutineResultSchema }),
    onSuccess: ({ routine }) => {
      const before = client.getQueryData<RoutineList>(routineKeys.list());
      if (before) client.setQueryData<RoutineList>(routineKeys.list(), { ...before, routines: before.routines.map((r) => (r.id === routine.id ? routine : r)) });
    },
    onSettled: () => client.invalidateQueries({ queryKey: routineKeys.list() }),
  });
}

/** Mock mode keeps changes in the fixtures, so a toggle stays put for the session. */
function requireMock(id: string): Routine {
  const routine = mockRoutines.routines.find((r) => r.id === id);
  if (!routine) throw new Error('Routine not found.');
  return routine;
}
