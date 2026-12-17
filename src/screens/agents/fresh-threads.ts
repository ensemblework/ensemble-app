import { create } from 'zustand';

/**
 * Threads that just appeared on this phone: one you started, or one an agent
 * started under its own (a team's member, `parentId`). Agents home and the
 * thread's strip of the agents it started bring these in with a short slide
 * and a soft glow, as Claude Duet brings in a task it spawns, so a new agent
 * reads as arriving rather than as the list changing under you.
 *
 * The first list the phone reads seeds what is known: nothing is fresh on
 * opening the app. A thread stays fresh for `FRESH_MS`.
 */

/** How long a new thread keeps its glow (ms). */
export const FRESH_MS = 2600;

/** The ids in `ids` not in `known`, and the new known set. `known` null means nothing has been read yet: nothing is new. */
export function newIds(known: ReadonlySet<string> | null, ids: readonly string[]): { added: string[]; known: Set<string> } {
  const next = new Set(known ?? []);
  const added: string[] = [];
  for (const id of ids) {
    if (next.has(id)) continue;
    next.add(id);
    if (known) added.push(id);
  }
  return { added, known: next };
}

type FreshStore = {
  /** Thread id → when it arrived (ms). */
  fresh: Readonly<Record<string, number>>;
  /** Note the threads in a list read from the server; new ones become fresh. */
  note: (ids: readonly string[]) => void;
};

let known: Set<string> | null = null;
const timers = new Map<string, ReturnType<typeof setTimeout>>();

export const useFreshThreads = create<FreshStore>((set) => ({
  fresh: {},
  note: (ids) => {
    const result = newIds(known, ids);
    known = result.known;
    if (!result.added.length) return;
    const now = Date.now();
    set((state) => {
      const fresh = { ...state.fresh };
      for (const id of result.added) fresh[id] = now;
      return { fresh };
    });
    for (const id of result.added) {
      const old = timers.get(id);
      if (old) clearTimeout(old);
      timers.set(
        id,
        setTimeout(() => {
          timers.delete(id);
          set((state) => {
            if (!(id in state.fresh)) return state;
            const fresh = { ...state.fresh };
            delete fresh[id];
            return { fresh };
          });
        }, FRESH_MS),
      );
    }
  },
}));

/** True while the thread is fresh (`FRESH_MS` after it appeared). */
export function useIsFresh(id: string): boolean {
  return useFreshThreads((state) => id in state.fresh);
}
