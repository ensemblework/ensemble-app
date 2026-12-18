import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * Which of the More area's sections are folded, kept on this device so a
 * section stays as it was left (More's groups, Files' Documents and Code).
 * Keys are `<screen>.<section>`; a key that is missing is open.
 */
type FoldState = {
  folded: Record<string, boolean>;
  toggle: (key: string) => void;
};

export const useFoldStore = create<FoldState>()(
  persist(
    (set) => ({
      folded: {},
      toggle: (key) => set((state) => ({ folded: { ...state.folded, [key]: !state.folded[key] } })),
    }),
    {
      name: 'ensemble.more-folds',
      storage: createJSONStorage(() => Storage),
      version: 1,
    },
  ),
);

/** Whether a section is open, and the toggle for it. */
export function useFold(key: string): [open: boolean, toggle: () => void] {
  const folded = useFoldStore((state) => Boolean(state.folded[key]));
  const toggle = useFoldStore((state) => state.toggle);
  return [!folded, () => toggle(key)];
}
