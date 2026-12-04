import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { config } from '@/api/config';
import { mockFavouritePageIds } from '@/mocks/pages';

/**
 * Favourite pages, kept on this phone: Ensemble has no favourites of its own. Saved with
 * expo-sqlite's key-value store, like the phone-only settings.
 */
type Favourites = {
  ids: string[];
  toggle: (id: string) => void;
};

export const useFavourites = create<Favourites>()(
  persist(
    (set) => ({
      ids: config.useMocks ? mockFavouritePageIds : [],
      toggle: (id) => set((state) => ({ ids: state.ids.includes(id) ? state.ids.filter((each) => each !== id) : [...state.ids, id] })),
    }),
    {
      name: config.useMocks ? 'ensemble.pages.favourites.mock' : 'ensemble.pages.favourites',
      storage: createJSONStorage(() => Storage),
      version: 1,
    },
  ),
);
