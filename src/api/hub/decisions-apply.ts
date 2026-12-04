import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Storage from 'expo-sqlite/kv-store';
import { z } from 'zod';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useAuth } from '@/auth/auth-store';
import { mockApplyQueue } from '@/mocks/needs-me';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';
import { applyKeys, heldWrites, type ApplyItem } from './decisions-apply-view';

export type { ApplyItem, HeldCall } from './decisions-apply-view';
export { applyArea, applyKeys, applySummary } from './decisions-apply-view';

/**
 * Needs me, Apply: changes a routine's run proposed and held for Apply (the
 * assistant holds every write as a preview; pressing Apply is the approval).
 * Server, in ensemblework/ensemble `apps/hub-api/src`:
 * - `GET /api/routines` (`routes/routines.ts`): each routine's `conversationId`.
 * - `GET /api/assistant/conversations/:id/messages` (`routes/assistant.ts`): the
 *   latest reply's `toolCalls` with `state: "awaiting_approval"` are the held writes
 *   (`routines/service.ts` counts the same ones for "N changes wait for Apply").
 * - `POST /api/assistant/apply { conversationId, calls }` applies them.
 *
 * The server has no "dismiss" for a held write: Dismiss hides the item on this
 * phone only (saved here), and it stays in the routine's conversation on the web.
 */

const RoutineSchema = z
  .object({ id: z.string(), title: z.string(), conversationId: z.string().nullable(), lastRunAt: z.string().nullable().optional() })
  .loose();
const RoutinesSchema = z.object({ routines: z.array(RoutineSchema) }).loose();

const ToolCallSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    area: z.string().optional(),
    summary: z.string().optional(),
    state: z.string().optional(),
    isWrite: z.boolean().optional(),
    input: z.record(z.string(), z.unknown()).optional(),
  })
  .loose();
const MessagesSchema = z
  .object({
    messages: z.array(z.object({ id: z.string(), role: z.string(), toolCalls: z.array(ToolCallSchema).nullable().catch([]), createdAt: z.string() }).loose()),
  })
  .loose();

export async function fetchApplyQueue(signal?: AbortSignal): Promise<ApplyItem[]> {
  let routines: z.infer<typeof RoutineSchema>[];
  try {
    routines = (await apiFetch('/api/routines', { schema: RoutinesSchema, signal })).routines;
  } catch (error) {
    // Routines off for this key or space: nothing waits for Apply.
    if (error instanceof ApiError && (error.status === 403 || error.status === 404)) return [];
    throw error;
  }
  const withChat = routines.filter((routine): routine is typeof routine & { conversationId: string } => Boolean(routine.conversationId));
  const items = await Promise.all(
    withChat.map(async (routine) => {
      const { messages } = await apiFetch(`/api/assistant/conversations/${encodeURIComponent(routine.conversationId)}/messages`, { schema: MessagesSchema, signal }).catch(
        (error: unknown) => {
          // The conversation was deleted on the web: nothing to apply there.
          if (error instanceof ApiError && error.status === 404) return { messages: [] };
          throw error;
        },
      );
      const held = heldWrites(messages);
      return held
        ? { id: `${routine.conversationId}:${held.messageId}`, routineId: routine.id, title: routine.title, conversationId: routine.conversationId, calls: held.calls, createdAt: held.createdAt }
        : null;
    }),
  );
  return items.filter((item): item is ApplyItem => item !== null).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function useApplyQueue() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  const hidden = useDismissedApply((s) => s.ids);
  return useQuery({
    queryKey: applyKeys.all,
    enabled: config.useMocks || signedIn,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockApplyQueue) : fetchApplyQueue(signal)),
    select: (items) => items.filter((item) => !hidden.includes(item.id)),
    refetchInterval: config.useMocks ? false : 60_000,
  });
}

/** Apply every held write of one item. It leaves the list at once; a failure brings it back. */
export function useApply() {
  const client = useQueryClient();
  return useMutation<unknown, Error, ApplyItem, { items?: ApplyItem[] }>({
    mutationFn: (item) =>
      config.useMocks
        ? Promise.resolve({})
        : apiFetch('/api/assistant/apply', {
            method: 'POST',
            body: { conversationId: item.conversationId, calls: item.calls.map((call) => ({ name: call.name, input: call.input, callId: call.id })) },
          }),
    onMutate: async (item) => {
      await client.cancelQueries({ queryKey: applyKeys.all });
      const items = client.getQueryData<ApplyItem[]>(applyKeys.all);
      if (items) client.setQueryData(applyKeys.all, items.filter((row) => row.id !== item.id));
      return { items };
    },
    onError: (_error, _item, context) => {
      if (context?.items) client.setQueryData(applyKeys.all, context.items);
    },
    onSettled: () => {
      if (!config.useMocks) void client.invalidateQueries({ queryKey: applyKeys.all });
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
