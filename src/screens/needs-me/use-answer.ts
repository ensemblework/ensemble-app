import { isClosedElsewhere, useDecide, type DecideInput } from '@/api/hub/decisions';
import type { DecisionView } from '@/api/hub/decisions-view';
import { haptics } from '@/utils/haptics';

import { useDrafts } from './drafts';

export type Answer = Pick<DecideInput, 'decision' | 'scope' | 'reason'>;

/**
 * Answer a request from a card or the detail. The card leaves at once
 * (`useDecide` is optimistic). A failure brings it back with the reason under
 * it and the reply still typed; answered elsewhere first, it stays gone and the
 * list says so once. Keep this hook in a screen that stays mounted while the
 * answer is sent.
 */
export function useAnswer() {
  const decide = useDecide();
  const setError = useDrafts((s) => s.setError);
  const setNotice = useDrafts((s) => s.setNotice);
  const clear = useDrafts((s) => s.clear);

  function answer(view: DecisionView, input: Answer, done?: (ok: boolean) => void) {
    setError(view.id, null);
    setNotice(null);
    // `mutateAsync`: each answer settles on its own, also when several cards are answered quickly.
    decide
      .mutateAsync({ id: view.id, ...input, confirmed: input.decision === 'allow' && view.confirm ? true : undefined })
      .then(() => {
        haptics.success();
        clear(view.id);
        done?.(true);
      })
      .catch((error: unknown) => {
        if (isClosedElsewhere(error)) {
          haptics.warning();
          clear(view.id);
          setNotice((error as Error).message || 'That was already answered somewhere else.');
          done?.(true);
          return;
        }
        haptics.error();
        setError(view.id, (error as Error).message || "Couldn't send that. Try again.");
        done?.(false);
      });
  }

  return { answer, sendingId: decide.isPending ? (decide.variables?.id ?? null) : null };
}
