import { useQuery } from '@tanstack/react-query';

import { fetchTurnTrace, traceSummary } from './messages';
import { nodeKeys } from './bootstrap';

/**
 * A node turn's trace in one line ("Done · gpt-5-mini · 40 s · 16 tool calls
 * · 12.4k tokens"), for the foot of the trace sheet. Only the owner of the
 * node that wrote the turn may read it (`GET /api/node/turns/:turnId/trace`).
 */
export function useNodeTurnTrace(turnId: string | null) {
  return useQuery({
    queryKey: [...nodeKeys.all, 'trace', turnId ?? ''] as const,
    enabled: Boolean(turnId),
    queryFn: () => fetchTurnTrace(turnId!).then(traceSummary),
    staleTime: 60_000,
    retry: false,
  });
}
