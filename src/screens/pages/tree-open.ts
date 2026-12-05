import { create } from 'zustand';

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
