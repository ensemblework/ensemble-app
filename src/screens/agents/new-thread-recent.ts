import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * The folders New thread started in lately, per computer, newest first (saved on this phone).
 * New thread offers them first, and starts in the newest one until another is picked.
 */
const MAX_RECENT = 5;

type RecentFolders = {
  byDevice: Record<string, string[]>;
  remember: (deviceId: string, path: string) => void;
};

export const useRecentFolders = create<RecentFolders>()(
  persist(
    (set) => ({
      byDevice: {},
      remember: (deviceId, path) => set((state) => ({ byDevice: { ...state.byDevice, [deviceId]: rememberFolder(state.byDevice[deviceId] ?? [], path) } })),
    }),
    { name: 'ensemble.agents.recent-folders', storage: createJSONStorage(() => Storage), version: 1 },
  ),
);

/** The list with `path` first, without repeats, at most five. */
export function rememberFolder(list: readonly string[], path: string): string[] {
  return [path, ...list.filter((row) => row !== path)].slice(0, MAX_RECENT);
}
