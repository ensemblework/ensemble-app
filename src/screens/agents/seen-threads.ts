import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { config } from '@/api/config';
import type { ThreadSummary } from '@/api/hub/threads';
import { isLive } from '@/api/hub/threads';
import { mockAgents } from '@/mocks/agents';

/** Mock mode starts with one finished thread unread, to show the dot. */
const mockUnread: readonly string[] = config.useMocks ? mockAgents.unread : [];

/**
 * Which turn of each thread was last seen on this phone, as the web keeps
 * `ensemble.code.seen` (thread id → last turn id) in the browser: a thread
 * whose latest turn finished after you last looked is unread. The first list
 * the phone reads is taken as seen, so nothing starts out unread.
 */
type SeenThreads = {
  seen: Record<string, string>;
  started: boolean;
  see: (threadId: string, turnId: string) => void;
  /** The first list: everything in it counts as seen. */
  start: (threads: readonly ThreadSummary[]) => void;
};

/** The server lists at most 200 threads; twice that is plenty. */
const MAX_SEEN = 400;

export const useSeenThreads = create<SeenThreads>()(
  persist(
    (set) => ({
      seen: {},
      started: false,
      see: (threadId, turnId) =>
        set((state) => {
          if (state.seen[threadId] === turnId) return state;
          // Newest last: the threads seen longest ago are the ones dropped past the limit.
          const next = { ...state.seen };
          delete next[threadId];
          next[threadId] = turnId;
          return { seen: Object.fromEntries(Object.entries(next).slice(-MAX_SEEN)) };
        }),
      start: (threads) =>
        set((state) =>
          state.started
            ? state
            : { started: true, seen: Object.fromEntries(threads.flatMap((thread) => (thread.last && !mockUnread.includes(thread.id) ? [[thread.id, thread.last.id]] : [])).slice(-MAX_SEEN)) },
        ),
    }),
    {
      name: config.useMocks ? 'ensemble.agents.seen.mock' : 'ensemble.agents.seen',
      storage: createJSONStorage(() => Storage),
      version: 1,
    },
  ),
);

/** A thread whose latest turn finished since it was last opened here. */
export function isUnread(thread: Pick<ThreadSummary, 'id' | 'last'>, seen: Readonly<Record<string, string>>): boolean {
  if (!thread.last || isLive(thread.last.status)) return false;
  return seen[thread.id] !== thread.last.id;
}
