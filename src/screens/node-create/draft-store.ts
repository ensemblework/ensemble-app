import { useNavigation } from 'expo-router';
import { useCallback } from 'react';
import { create } from 'zustand';

import type { NodeDraft, NodeField } from './node-draft';

/**
 * The draft of the node being made, shared by the three Create steps.
 * In memory only: it survives moving between the steps and a failed
 * Create node, and is cleared when the node is made or Create closes.
 */

/** Refusals from the server that belong to a field of step 2, shown there after a failed Create node. */
export type Refused = { name?: string; slug?: string; look?: string };

type DraftStore = {
  draft: NodeDraft | null;
  refused: Refused;
  setRefused: (refused: Refused) => void;
  start: (draft: NodeDraft) => void;
  update: (patch: Partial<NodeDraft>, field?: NodeField) => void;
  replace: (draft: NodeDraft) => void;
  clear: () => void;
};

export const useNodeDraft = create<DraftStore>()((set) => ({
  draft: null,
  refused: {},
  setRefused: (refused) => set({ refused }),
  start: (draft) => set({ draft, refused: {} }),
  update: (patch, field) =>
    set(({ draft }) => {
      if (!draft) return {};
      const edited = field && !draft.edited.includes(field) ? [...draft.edited, field] : draft.edited;
      return { draft: { ...draft, ...patch, edited } };
    }),
  replace: (draft) => set({ draft }),
  clear: () => set({ draft: null, refused: {} }),
}));

/** Closes the whole Create modal from any of its steps, and drops the draft. */
export function useCloseCreate() {
  const navigation = useNavigation();
  const clear = useNodeDraft((state) => state.clear);
  return useCallback(() => {
    clear();
    navigation.getParent()?.goBack();
  }, [clear, navigation]);
}
