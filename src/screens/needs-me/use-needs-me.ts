import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { decisionKeys, usePendingDecisions } from '@/api/hub/decisions';
import { applyKeys, useApplyQueue } from '@/api/hub/decisions-apply';
import { needsMeList, type NeedsMeFilter } from '@/api/hub/decisions-list';
import { useNodeCards } from '@/api/hub/decisions-node';
import { useWaitingTasks } from '@/api/hub/decisions-waiting';
import { shellKeys } from '@/api/hub/shell';

/**
 * Everything Needs me lists, from its four reads: requests (`/api/decisions`,
 * with a node's computer questions), cards nodes wait on (`/api/node/approvals`), routine changes waiting for Apply
 * (`/api/routines` + conversations) and blocked tasks (`/api/tasks?needsMe=true`).
 * `ready` once every read has answered, so "All clear" never shows early.
 * `failed`: some read failed. `decisionsFailed`: the requests themselves did,
 * so the list cannot say it is clear.
 */
export function useNeedsMe(filter: NeedsMeFilter = 'all') {
  const client = useQueryClient();
  const decisions = usePendingDecisions();
  const node = useNodeCards();
  const apply = useApplyQueue();
  const waiting = useWaitingTasks();
  const reads = [decisions, node, apply, waiting];

  const list = useMemo(
    () =>
      needsMeList(
        { decisions: decisions.data ?? [], nodeCards: node.data?.approvals ?? [], apply: apply.data ?? [], waiting: waiting.data ?? [] },
        filter,
      ),
    [decisions.data, node.data, apply.data, waiting.data, filter],
  );

  const ready = reads.every((read) => read.data !== undefined || read.isError);
  const failed = reads.some((read) => read.isError);
  const decisionsFailed = decisions.isError && decisions.data === undefined;

  function refresh() {
    return Promise.allSettled([
      client.refetchQueries({ queryKey: decisionKeys.all }),
      client.refetchQueries({ queryKey: applyKeys.all }),
      client.refetchQueries({ queryKey: shellKeys.all }),
    ]);
  }

  return { list, decisions: decisions.data ?? [], ready, failed, decisionsFailed, refresh };
}
