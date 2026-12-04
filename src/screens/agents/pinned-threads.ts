import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { config } from '@/api/config';
import { mockAgents } from '@/mocks/agents';

/**
 * Threads pinned on Agents home. Pins live on this phone only, as the web keeps
 * its own in the browser (`ensemble.code.pinned`, at most 50): the server has
 * no pinned field for a thread.
 */
const MAX_PINNED = 50;

type PinnedThreads = {
  ids: string[];
  toggle: (id: string) => void;
};

export const usePinnedThreads = create<PinnedThreads>()(
  persist(
    (set) => ({
      ids: config.useMocks ? [...mockAgents.pinned] : [],
      toggle: (id) => set((state) => ({ ids: state.ids.includes(id) ? state.ids.filter((row) => row !== id) : [id, ...state.ids].slice(0, MAX_PINNED) })),
    }),
    {
      name: config.useMocks ? 'ensemble.agents.pinned.mock' : 'ensemble.agents.pinned',
      storage: createJSONStorage(() => Storage),
      version: 1,
    },
  ),
);
