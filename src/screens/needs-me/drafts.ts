import { create } from 'zustand';

/**
 * What the person typed or picked on a Needs me card, and why an answer
 * failed, by request id. Outside the cards, so a card that leaves at once and
 * comes back after a failure still has the reply that was typed. In memory
 * only: a reply is not kept across app restarts.
 */
type Drafts = {
  replies: Record<string, string>;
  picks: Record<string, string[]>;
  errors: Record<string, string>;
  /** One line at the top of the list: something was answered elsewhere first. */
  notice: string | null;
  setReply: (id: string, text: string) => void;
  togglePick: (id: string, option: string) => void;
  setError: (id: string, message: string | null) => void;
  setNotice: (notice: string | null) => void;
  /** The answer went through: forget the draft. */
  clear: (id: string) => void;
};

export const useDrafts = create<Drafts>()((set) => ({
  replies: {},
  picks: {},
  errors: {},
  notice: null,
  setReply: (id, text) => set((state) => ({ replies: { ...state.replies, [id]: text } })),
  togglePick: (id, option) =>
    set((state) => {
      const current = state.picks[id] ?? [];
      return { picks: { ...state.picks, [id]: current.includes(option) ? current.filter((item) => item !== option) : [...current, option] } };
    }),
  setError: (id, message) =>
    set((state) => {
      const errors = { ...state.errors };
      if (message) errors[id] = message;
      else delete errors[id];
      return { errors };
    }),
  setNotice: (notice) => set({ notice }),
  clear: (id) =>
    set((state) => {
      const replies = { ...state.replies };
      const picks = { ...state.picks };
      const errors = { ...state.errors };
      delete replies[id];
      delete picks[id];
      delete errors[id];
      return { replies, picks, errors };
    }),
}));
