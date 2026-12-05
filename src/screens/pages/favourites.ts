import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { config } from '@/api/config';
import { mockFavouritePageIds } from '@/mocks/pages';

/**
 * Favourites, kept on this phone: Ensemble has no favourites of its own. Pages (and task pages),
 * boards and projects can be favourites; the Pages tab lists them at the top. Saved with
 * expo-sqlite's key-value store, like the phone-only settings.
 */
type Favourites = {
  /** Pages and task pages, by id (the page screen's ••• toggles these). */
  ids: string[];
  boards: string[];
  projects: string[];
  toggle: (id: string) => void;
  toggleBoard: (id: string) => void;
  toggleProject: (id: string) => void;
  /** Forgets one that is gone (deleted, in Trash). */
  forget: (id: string) => void;
};

const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((each) => each !== id) : [...list, id]);

export const useFavourites = create<Favourites>()(
  persist(
    (set) => ({
      ids: config.useMocks ? mockFavouritePageIds : [],
      boards: config.useMocks ? ['b-reading'] : [],
      projects: config.useMocks ? ['pr-phone'] : [],
      toggle: (id) => set((state) => ({ ids: flip(state.ids, id) })),
      toggleBoard: (id) => set((state) => ({ boards: flip(state.boards, id) })),
      toggleProject: (id) => set((state) => ({ projects: flip(state.projects, id) })),
      forget: (id) =>
        set((state) => ({ ids: state.ids.filter((each) => each !== id), boards: state.boards.filter((each) => each !== id), projects: state.projects.filter((each) => each !== id) })),
    }),
    {
      name: config.useMocks ? 'ensemble.pages.favourites.mock' : 'ensemble.pages.favourites',
      storage: createJSONStorage(() => Storage),
      version: 2,
      // Version 1 kept pages only.
      migrate: (saved, version) => {
        const old = (saved ?? {}) as Partial<Favourites>;
        return version < 2 ? { ids: old.ids ?? [], boards: [], projects: [] } : old;
      },
      partialize: (state) => ({ ids: state.ids, boards: state.boards, projects: state.projects }),
    },
  ),
);
