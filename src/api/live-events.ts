import type { EventSourceMessage } from 'eventsource-parser';
import { useEffect } from 'react';

import { useAuth } from '@/auth/auth-store';

import { apiFetch } from './client';
import { config } from './config';
import { decisionKeys } from './hub/decisions';
import { shellKeys } from './hub/shell';
import { nodeKeys } from './node/bootstrap';
import { queryClient } from './query-client';
import { openEventStream } from './sse';

/**
 * Keeps caches fresh while the app is open: one hub stream and one Node
 * stream. Each event invalidates the queries it affects. Add a line here when
 * a new screen depends on an event (event names: docs/SYSTEM_DESIGN.md).
 */
const HUB_EVENTS: Record<string, readonly (readonly string[])[]> = {
  decision: [decisionKeys.all, shellKeys.all],
  permission: [decisionKeys.all, shellKeys.all],
  question: [decisionKeys.all, shellKeys.all],
};

const NODE_EVENTS: Record<string, readonly (readonly string[])[]> = {
  'node.room': [nodeKeys.bootstrap()],
  'node.needs': [shellKeys.all],
};

function invalidate(map: typeof HUB_EVENTS, event: EventSourceMessage) {
  for (const key of map[event.event ?? 'message'] ?? []) void queryClient.invalidateQueries({ queryKey: key });
}

export function useLiveEvents() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  useEffect(() => {
    if (config.useMocks || !signedIn) return;
    const controller = new AbortController();
    void openEventStream({
      // The hub stream needs a short-lived ticket, fetched again on every reconnect.
      path: async () => {
        const { ticket } = await apiFetch<{ ticket: string }>('/api/events/ticket', { method: 'POST' });
        return `/api/events?ticket=${encodeURIComponent(ticket)}`;
      },
      onEvent: (e) => invalidate(HUB_EVENTS, e),
      signal: controller.signal,
    });
    void openEventStream({ path: '/api/node/events', onEvent: (e) => invalidate(NODE_EVENTS, e), signal: controller.signal });
    return () => controller.abort();
  }, [signedIn]);
}
