import { useMutation, useQueryClient } from '@tanstack/react-query';
import { create } from 'zustand';

import { decideKey, decisionKeys, isClosedElsewhere, postDecision, takeOutOfNeedsMe, type DecideBody } from '../hub/decisions';
import { useMockNeedsMe } from '../hub/decisions-mock';
import { shellKeys } from '../hub/shell';
import { config } from '../config';
import { nodeKeys } from './bootstrap';
import type { LocalAnswer } from './card-answers';
import type { NodeMessage } from './messages-schema';

export * from './card-answers';

/**
 * The cards in a Node chat that are an Ensemble decision underneath, answered
 * in the chat with `POST /api/decisions/:decisionId/decide`, the same call
 * Ensemble Node's cards make, so an answer here, in Needs me, on the web or
 * in the CLI settles the same question once:
 *
 * - `computer`: the node's computer (or the agent's own calls on the owner's
 *   AI plan, or an app on a screen) asks before a first use. Its options as
 *   buttons, in Ensemble Node's words and order (`computerChoices` in
 *   `apps/node-web/lib/checkpoints.ts`), plus Don't allow.
 * - `run_decision`: a coding agent in a run the node started asks a question
 *   (options, a typed answer where the server takes one) or for permission
 *   (Allow once, Don't allow; confirmed first when the card says `confirm`).
 *   One only its computer approves offers no answer: the server refuses the
 *   phone's (`runDecisionView`).
 *
 * The card reads as answered at once (`useLocalAnswers`); the server's own
 * update of the card (`node.message.updated`) wins as soon as it arrives.
 * Answered elsewhere first (409): the room is read again to show how.
 * The rules and words are in `card-answers.ts` (pure, re-exported here).
 */

// ── Answered here, before the server says so ─────────────────────────────────

/** Answers given on this phone, by card id, until the card itself says so (or the answer failed). */
export const useLocalAnswers = create<{ byCard: Record<string, LocalAnswer>; set: (cardId: string, answer: LocalAnswer) => void; clear: (cardId: string) => void }>()((set) => ({
  byCard: {},
  set: (cardId, answer) => set((state) => ({ byCard: { ...state.byCard, [cardId]: answer } })),
  clear: (cardId) =>
    set((state) => {
      if (!(cardId in state.byCard)) return state;
      const next = { ...state.byCard };
      delete next[cardId];
      return { byCard: next };
    }),
}));

/** `id`: the card's decision (`data.decisionId`), as Needs me knows it. */
export type AnswerCardInput = { id: string; message: Pick<NodeMessage, 'id' | 'roomId'>; body: DecideBody; local: LocalAnswer };

/**
 * Answer a card's decision. The card reads as answered at once, and the
 * request leaves Needs me while it is sent (`decideKey`). A failure brings
 * the card back with the reason; 409 (answered or closed elsewhere first)
 * reads the room again, so the card shows how.
 */
export function useAnswerCard() {
  const client = useQueryClient();
  return useMutation<unknown, Error, AnswerCardInput>({
    // Needs me hides a request while an answer with this key and id is on its way.
    mutationKey: decideKey,
    mutationFn: ({ id, body }) => {
      if (config.useMocks) {
        useMockNeedsMe.getState().answer(id);
        return Promise.resolve({});
      }
      return postDecision(id, body);
    },
    onMutate: ({ id, message, local }) => {
      useLocalAnswers.getState().set(message.id, local);
      takeOutOfNeedsMe(client, id);
    },
    onError: (error, { message }) => {
      if (isClosedElsewhere(error)) {
        void client.invalidateQueries({ queryKey: nodeKeys.messages(message.roomId) });
        return;
      }
      useLocalAnswers.getState().clear(message.id);
    },
    onSettled: () => {
      if (client.isMutating({ mutationKey: decideKey }) > 1) return;
      void client.invalidateQueries({ queryKey: decisionKeys.all });
      void client.invalidateQueries({ queryKey: shellKeys.all });
      void client.invalidateQueries({ queryKey: nodeKeys.activity() });
    },
  });
}
