import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { PageSort } from '@/api/hub/pages-tree';

/**
 * Which boards and pages are open in the Pages tree. Every board starts closed, so the tree shows
 * pages first; what the person opens stays open while the app runs (it is not saved).
 */
type TreeOpen = {
  open: ReadonlySet<string>;
  toggle: (key: string) => void;
};

export const useTreeOpen = create<TreeOpen>()((set) => ({
  open: new Set<string>(),
  toggle: (key) =>
    set((state) => {
      const open = new Set(state.open);
      if (open.has(key)) open.delete(key);
      else open.add(key);
      return { open };
    }),
}));

/**
 * How the Pages tree orders pages, and which of Pages / Boards / Projects shows: kept on the
 * phone, as the web keeps its Pages sort.
 */
type PagesView = {
  sort: PageSort;
  tab: number;
  setSort: (sort: PageSort) => void;
  setTab: (tab: number) => void;
};

export const usePagesView = create<PagesView>()(
  persist(
    (set) => ({
      sort: 'title',
      tab: 0,
      setSort: (sort) => set({ sort }),
      setTab: (tab) => set({ tab }),
    }),
    { name: 'ensemble.pages.view', storage: createJSONStorage(() => Storage), version: 1 },
  ),
);
