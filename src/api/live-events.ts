import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { focusManager } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';

import { apiFetch } from './client';
import { config } from './config';
import { decisionKeys } from './hub/decisions';
import { shellKeys } from './hub/shell';
import { todayKeys } from './hub/today';
import { nodeKeys } from './node/bootstrap';
import { frameRoomId, mergeNodeFrame } from './node/frames';
import type { StreamEvent } from './stream-reconnect';

/**
 * Which queries an event refreshes. Names are the hub and Node streams in
 * docs/SYSTEM_DESIGN.md section 6, plus events the hub actually publishes for
 * the same data (`approval`, `assistant.acted`, `undo.changed`).
 *
 * `agent` is listed and refreshes nothing yet: runs emit it often, and the
 * thread screen is not built. Add that screen's keys here, not `shell`.
 * `node.frame` is absent on purpose: it merges into the message cache.
 */
export const HUB_EVENTS: Record<string, readonly QueryKey[]> = {
  decision: [decisionKeys.all, shellKeys.all],
  permission: [decisionKeys.all, shellKeys.all],
  question: [decisionKeys.all, shellKeys.all],
  approval: [decisionKeys.all, shellKeys.all],
  task: [todayKeys.all, shellKeys.all],
  page: [],
  board: [todayKeys.all],
  labels: [todayKeys.all],
  routine: [todayKeys.brief],
  notification: [],
  'settings.changed': [shellKeys.all],
  device: [],
  agent: [],
  'assistant.acted': [todayKeys.all, shellKeys.all],
  'undo.changed': [todayKeys.all, shellKeys.all],
  'reminder.due': [shellKeys.all],
};

export const NODE_EVENTS: Record<string, readonly QueryKey[]> = {
  'node.message': [nodeKeys.all],
  'node.message.updated': [nodeKeys.all],
  'node.room': [nodeKeys.bootstrap()],
  'node.status': [nodeKeys.bootstrap()],
  'node.needs': [shellKeys.all, decisionKeys.all],
  'node.files': [nodeKeys.all],
  'node.cards': [nodeKeys.all],
};

export function queriesForEvent(event: string): readonly QueryKey[] {
  return HUB_EVENTS[event] ?? NODE_EVENTS[event] ?? [];
}

const TicketSchema = z.object({ ticket: z.string().min(1) }).loose();

/** Apply one stream event: invalidate the mapped queries, or merge a frame. */
export function applyLiveEvent(client: QueryClient, event: string, data: unknown): void {
  if (event === 'ping' || event === 'message') return;
  if (event === 'node.frame') {
    const roomId = frameRoomId(data);
    if (!roomId) return;
    const key = nodeKeys.messages(roomId);
    const current = client.getQueryData(key);
    if (!Array.isArray(current)) return;
    const next = mergeNodeFrame(current, data);
    if (next && next !== current) client.setQueryData(key, next);
    return;
  }
  for (const queryKey of queriesForEvent(event)) void client.invalidateQueries({ queryKey });
}

function onStreamEvent(client: QueryClient, event: StreamEvent) {
  let data: unknown;
  if (event.data) {
    try {
      data = JSON.parse(event.data) as unknown;
    } catch {
      data = undefined;
    }
  }
  applyLiveEvent(client, event.event || 'message', data);
}

/**
 * Hub and Node streams while the app is signed in and in the foreground.
 * Coming back to the foreground refetches active queries and opens the
 * streams again. Needs me also polls: `useShell` and `usePendingDecisions`.
 */
export function useLiveEvents() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  const [active, setActive] = useState(AppState.currentState !== 'background');

  useEffect(() => {
    let remove = () => {};
    let disposed = false;
    // The query client starts a timer. Load it here so importing this module from a test does not.
    void import('./query-client').then(({ queryClient }) => {
      if (disposed) return;
      // Read the state again: it may have changed while the import loaded.
      let wasActive = AppState.currentState !== 'background';
      setActive(wasActive);
      if (Platform.OS !== 'web') focusManager.setFocused(wasActive);
      const sub = AppState.addEventListener('change', (next) => {
        // Only `background` closes the streams. iOS passes through `inactive` for
        // Control Centre, the app switcher and Face ID; that is not leaving the app.
        const on = next !== 'background';
        if (on === wasActive) return;
        wasActive = on;
        if (Platform.OS !== 'web') focusManager.setFocused(on);
        setActive(on);
        if (on && !config.useMocks) void queryClient.invalidateQueries({ refetchType: 'active' });
      });
      remove = () => sub.remove();
    });
    return () => {
      disposed = true;
      remove();
    };
  }, []);

  useEffect(() => {
    if (config.useMocks || !signedIn || !active) return;
    const controller = new AbortController();
    // Loaded on connect so tests of the map do not pull the streaming parser.
    void Promise.all([import('./sse'), import('./query-client')]).then(([{ openEventStream }, { queryClient }]) => {
      if (controller.signal.aborted) return;
      const refetch = () => {
        void queryClient.invalidateQueries({ refetchType: 'active' });
      };
      const onEvent = (event: StreamEvent) => onStreamEvent(queryClient, event);
      void openEventStream({
        path: async () => {
          const { ticket } = await apiFetch('/api/events/ticket', { method: 'POST', schema: TicketSchema });
          return `/api/events?ticket=${encodeURIComponent(ticket)}`;
        },
        onEvent,
        onReconnect: refetch,
        signal: controller.signal,
      });
      void openEventStream({ path: '/api/node/events', onEvent, onReconnect: refetch, signal: controller.signal });
    });
    return () => controller.abort();
  }, [signedIn, active]);
}
