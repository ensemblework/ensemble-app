import { useMutation, useMutationState, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import Storage from 'expo-sqlite/kv-store';
import { z } from 'zod';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useAuth } from '@/auth/auth-store';
import { mockApplyRoutines } from '@/mocks/needs-me';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';
import { applyKeys, heldWrites, type ApplyItem } from './decisions-apply-view';
import { mockHeldItem, useMockNeedsMe } from './decisions-mock';

export type { ApplyItem, HeldCall } from './decisions-apply-view';
export { applyArea, applyKeys, applySummary } from './decisions-apply-view';

/**
 * Needs me, Apply: changes a routine's run proposed and held for Apply (the
 * assistant holds every write as a preview; pressing Apply is the approval).
 * Server, in ensemblework/ensemble `apps/hub-api/src`:
 * - `GET /api/routines` (`routes/routines.ts`): each routine's `conversationId` and `lastRunAt`.
 * - `GET /api/assistant/conversations/:id/messages` (`routes/assistant.ts`): the
 *   latest reply's `toolCalls` with `state: "awaiting_approval"` are the held writes
 *   (`routines/service.ts` counts the same ones for "N changes wait for Apply"); a
 *   `failed` one can be applied again by its id.
 * - `POST /api/assistant/apply { conversationId, calls }` applies them; `partial: true`
 *   with `failed` when some did not apply.
 *
 * Each conversation is read once per run (its key holds `lastRunAt`) and again
 * only after an Apply or a `routine` / `assistant.acted` event; the poll reads the
 * routine list alone. One conversation that fails to load leaves the others.
 *
 * The server has no "dismiss" for a held write: Dismiss hides the item on this
 * phone only (saved here), and it stays in the routine's conversation on the web.
 */

const RoutineSchema = z
  .object({ id: z.string(), title: z.string(), conversationId: z.string().nullable(), lastRunAt: z.string().nullable().optional() })
  .loose();
const RoutinesSchema = z.object({ routines: z.array(RoutineSchema) }).loose();
export type ApplyRoutine = z.infer<typeof RoutineSchema>;

const ToolCallSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    area: z.string().optional(),
    summary: z.string().optional(),
    state: z.string().optional(),
    isWrite: z.boolean().optional(),
    error: z.string().optional(),
    input: z.record(z.string(), z.unknown()).optional(),
  })
  .loose();
const MessagesSchema = z
  .object({
    messages: z.array(z.object({ id: z.string(), role: z.string(), toolCalls: z.array(ToolCallSchema).nullable().catch([]), createdAt: z.string() }).loose()),
  })
  .loose();

const ApplyResultSchema = z
  .object({
    partial: z.boolean().optional(),
    failed: z.array(z.object({ name: z.string().optional(), error: z.string().optional() }).loose()).optional(),
  })
  .loose();

const routinesKey = [...applyKeys.all, 'routines'] as const;
const chatKey = (conversationId: string) => [...applyKeys.all, 'chat', conversationId] as const;
const applyKey = ['apply'] as const;

async function fetchRoutines(signal?: AbortSignal): Promise<ApplyRoutine[]> {
  try {
    return (await apiFetch('/api/routines', { schema: RoutinesSchema, signal })).routines;
  } catch (error) {
    // Routines off for this key or space: nothing waits for Apply.
    if (error instanceof ApiError && (error.status === 403 || error.status === 404)) return [];
    throw error;
  }
}

async function fetchHeld(routine: ApplyRoutine & { conversationId: string }, signal?: AbortSignal): Promise<ApplyItem | null> {
  let messages: z.infer<typeof MessagesSchema>['messages'];
  try {
    messages = (await apiFetch(`/api/assistant/conversations/${encodeURIComponent(routine.conversationId)}/messages`, { schema: MessagesSchema, signal })).messages;
  } catch (error) {
    // The conversation was deleted on the web: nothing to apply there.
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
  const held = heldWrites(messages);
  return held
    ? { id: `${routine.conversationId}:${held.messageId}`, routineId: routine.id, title: routine.title, conversationId: routine.conversationId, calls: held.calls, createdAt: held.createdAt }
    : null;
}

export type ApplyQueue = { data: ApplyItem[] | undefined; isError: boolean };

/** Routine changes waiting for Apply, newest first, without the ones dismissed here or being applied now. */
export function useApplyQueue(): ApplyQueue {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  const hidden = useDismissedApply((s) => s.ids);
  const applying = useMutationState({
    filters: { mutationKey: applyKey, status: 'pending' },
    select: (mutation) => (mutation.state.variables as ApplyItem | undefined)?.id ?? '',
  });
  const routines = useQuery({
    queryKey: routinesKey,
    enabled: config.useMocks || signedIn,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockApplyRoutines) : fetchRoutines(signal)),
    refetchInterval: config.useMocks ? false : 60_000,
  });
  const withChat = (routines.data ?? []).filter((routine): routine is ApplyRoutine & { conversationId: string } => Boolean(routine.conversationId));
  return useQueries({
    queries: withChat.map((routine) => ({
      queryKey: [...chatKey(routine.conversationId), routine.lastRunAt ?? ''],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        config.useMocks ? Promise.resolve(mockHeldItem(routine.conversationId)) : fetchHeld(routine, signal),
      // A new run changes `lastRunAt`, and so the key; Apply and events refresh it.
      staleTime: Infinity,
    })),
    combine: (chats): ApplyQueue => {
      if (routines.data === undefined) return { data: undefined, isError: routines.isError };
      // Wait for every conversation once, so "All clear" never shows early. A failed one counts as read.
      if (chats.some((chat) => chat.isPending && chat.fetchStatus !== 'idle')) return { data: undefined, isError: false };
      const items = chats
        .map((chat) => chat.data)
        .filter((item): item is ApplyItem => Boolean(item) && !hidden.includes(item!.id) && !applying.includes(item!.id))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { data: items, isError: routines.isError };
    },
  });
}

/**
 * Apply every held write of one item. It leaves the list at once and comes back
 * if Apply fails. Some changes not applying (`partial`) is an error too: the
 * item comes back with the ones that failed, which can be applied again.
 */
export function useApply() {
  const client = useQueryClient();
  return useMutation<unknown, Error, ApplyItem>({
    mutationKey: applyKey,
    mutationFn: async (item) => {
      if (config.useMocks) {
        // Out of the mock store, so the mock shell's count drops as well.
        useMockNeedsMe.getState().answer(item.id);
        return {};
      }
      const result = await apiFetch('/api/assistant/apply', {
        method: 'POST',
        schema: ApplyResultSchema,
        body: { conversationId: item.conversationId, calls: item.calls.map((call) => ({ name: call.name, input: call.input, callId: call.id })) },
      });
      if (result.partial) {
        const reason = result.failed?.find((row) => row.error)?.error;
        throw new Error(`Some changes did not apply${reason ? `: ${reason}` : '.'} Try again.`);
      }
      return result;
    },
    onSuccess: (_result, item) => {
      client.setQueriesData<ApplyItem | null>({ queryKey: chatKey(item.conversationId) }, null);
    },
    onSettled: (_result, _error, item) => {
      if (config.useMocks) return;
      void client.invalidateQueries({ queryKey: chatKey(item.conversationId) });
    },
  });
}

type Dismissed = { ids: string[]; dismiss: (id: string) => void };

/** Apply items hidden on this phone. Kept to the latest 200. */
export const useDismissedApply = create<Dismissed>()(
  persist(
    (set) => ({
      ids: [],
      dismiss: (id) => set((state) => ({ ids: [id, ...state.ids.filter((known) => known !== id)].slice(0, 200) })),
    }),
    { name: 'ensemble.needs-me.dismissed-apply', storage: createJSONStorage(() => Storage), version: 1 },
  ),
);
