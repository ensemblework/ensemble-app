import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { focusManager } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';

import { apiFetch } from './client';
import { config } from './config';
import { agentsEvents } from './events/agents';
import { moreSettingsEvents } from './events/more-settings';
import { nodeChatsEvents } from './events/node-chats';
import { nodeCreateEvents } from './events/node-create';
import { pagesEvents } from './events/pages';
import { todayNeedsMeEvents } from './events/today-needs-me';
import type { AreaEvents, EventMap } from './events/types';
import { isBoardFrameEvent, noticeBoardFrame, noticeBoardLive, noticeDrawings, resumeDrawings } from './hub/drawing-notices';
import { applyNodeStreamEvent, forgetStatuses } from './node/frames';
import { rereadOpenCards } from './node/reread-cards';
import { nodeStreamHealth, useNodeStream } from './node/stream-health';
import { PRESENCE_CLIENT } from './presence';
import type { StreamEvent } from './stream-reconnect';

/**
 * Which queries an event refreshes. Each area lists its own events in
 * `src/api/events/<area>.ts` (docs/WORK_SPLIT.md); this file merges them.
 * Names are the hub and Node streams in docs/SYSTEM_DESIGN.md section 6, plus
 * events the hub publishes for the same data (`approval`, `assistant.acted`,
 * `undo.changed`). A known event with no screen yet maps to no queries.
 * `node.frame` is in no map on purpose: it merges into the room's drafts.
 */
export const AREA_EVENTS: readonly AreaEvents[] = [todayNeedsMeEvents, agentsEvents, nodeChatsEvents, nodeCreateEvents, pagesEvents, moreSettingsEvents];

/** Merge area maps: an event listed by several areas refreshes every area's queries, once each. */
export function mergeEventMaps(maps: readonly EventMap[]): Record<string, readonly QueryKey[]> {
  const merged: Record<string, QueryKey[]> = Object.create(null) as Record<string, QueryKey[]>;
  for (const map of maps) {
    for (const [event, keys] of Object.entries(map)) {
      const list = (merged[event] ??= []);
      for (const key of keys) {
        const id = JSON.stringify(key);
        if (!list.some((existing) => JSON.stringify(existing) === id)) list.push(key);
      }
    }
  }
  return merged;
}

export const HUB_EVENTS = mergeEventMaps(AREA_EVENTS.map((area) => area.hub));
export const NODE_EVENTS = mergeEventMaps(AREA_EVENTS.map((area) => area.node));

export function queriesForEvent(event: string): readonly QueryKey[] {
  return HUB_EVENTS[event] ?? NODE_EVENTS[event] ?? [];
}

/** Written model → the queries that show it, from every area (the hub's `changed` frame, ensemble #661). */
export const MODEL_EVENTS = mergeEventMaps(AREA_EVENTS.map((area) => area.models ?? {}));

/** The queries a `changed` frame makes stale, once each. */
export function queriesForModels(models: readonly string[]): QueryKey[] {
  const seen = new Set<string>();
  const keys: QueryKey[] = [];
  for (const model of models) {
    for (const key of MODEL_EVENTS[model] ?? []) {
      const id = JSON.stringify(key);
      if (seen.has(id)) continue;
      seen.add(id);
      keys.push(key);
    }
  }
  return keys;
}

/** The `changed` frame's models, read defensively: anything else names none. */
export function changedModels(data: unknown): string[] {
  const models = data && typeof data === 'object' ? (data as { models?: unknown }).models : undefined;
  return Array.isArray(models) ? models.filter((model): model is string => typeof model === 'string') : [];
}

const TicketSchema = z.object({ ticket: z.string().min(1) }).loose();

/** Apply one stream event: invalidate the mapped queries, or merge a frame. */
export function applyLiveEvent(client: QueryClient, event: string, data: unknown): void {
  if (event === 'ping' || event === 'message') return;
  // Any write a screen shows, told by the hub once it commits, even where its writer sent no event of its own.
  if (event === 'changed') {
    for (const queryKey of queriesForModels(changedModels(data))) void client.invalidateQueries({ queryKey });
    return;
  }
  // Node messages and frames patch the room's caches (src/api/node/frames.ts); a frame stops here.
  if (applyNodeStreamEvent(client, event, data)) return;
  // An open whiteboard fetches the rows it names (src/api/hub/drawing-notices.ts).
  if (event === 'drawing.changed') noticeDrawings(data);
  if (event === 'whiteboard.live') noticeBoardLive(data);
  // Pointers, strokes in progress and who is on a board reach only the screens watching it: nothing to refetch.
  if (isBoardFrameEvent(event)) return noticeBoardFrame(event, data);
  // Needs me changed (an ask asked or answered anywhere): the chats' matching open cards are read again too (src/api/node/reread-cards.ts).
  if (event === 'node.needs') rereadOpenCards(client, isNeedsFrame(data) ? data.id : null);
  for (const queryKey of queriesForEvent(event)) void client.invalidateQueries({ queryKey });
}

const isNeedsFrame = (data: unknown): data is { id: string } => typeof data === 'object' && data !== null && typeof (data as { id?: unknown }).id === 'string';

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

/** Whether this launch has opened the streams before: later openings refetch once open (`resumed`). */
let streamsOpened = false;
/** Streams that open within this long of each other refetch once. */
const RESYNC_MS = 1000;

/**
 * Hub and Node streams while the app is signed in and in the foreground.
 * Coming back to the foreground opens the streams again, and they refetch the
 * active queries once both are open (events sent meanwhile are not replayed).
 * Needs me also polls: `useShell` and `usePendingDecisions`.
 */
export function useLiveEvents() {
  const signedIn = useAuth((s) => s.status === 'signed-in');
  const retries = useNodeStream((s) => s.retries);
  const [active, setActive] = useState(AppState.currentState !== 'background');

  useEffect(() => {
    let remove = () => {};
    let disposed = false;
    // The query client starts a timer. Load it here so importing this module from a test does not.
    void import('./query-client').then(() => {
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
        // Coming back, the streams open again and refetch once both are open (`resumed`): nothing is read twice.
        setActive(on);
      });
      remove = () => sub.remove();
    });
    return () => {
      disposed = true;
      remove();
    };
  }, []);

  useEffect(() => {
    // Signed out: the next sign-in's first streams are a fresh start, not a return.
    if (!signedIn) streamsOpened = false;
    if (config.useMocks || !signedIn || !active) return;
    const controller = new AbortController();
    // Opened again as the app comes back: what happened while the streams were shut (an ask asked or answered) is read
    // once they are open, so nothing sent between the foreground refetch and the new streams is lost.
    const resumed = streamsOpened;
    streamsOpened = true;
    // Loaded on connect so tests of the map do not pull the streaming parser.
    void Promise.all([import('./sse'), import('./query-client')]).then(([{ openEventStream }, { queryClient }]) => {
      if (controller.signal.aborted) return;
      // Both streams opening (again) within a moment of each other refetch once; a fetch already running is kept.
      let timer: ReturnType<typeof setTimeout> | null = null;
      const refetch = () => {
        if (timer) return;
        timer = setTimeout(() => {
          timer = null;
          void queryClient.invalidateQueries({ refetchType: 'active' }, { cancelRefetch: false });
        }, RESYNC_MS);
      };
      controller.signal.addEventListener('abort', () => timer && clearTimeout(timer), { once: true });
      const onEvent = (event: StreamEvent) => onStreamEvent(queryClient, event);
      void openEventStream({
        path: async () => {
          // The stream names this screen with the watch's client id, so a whiteboard's live frames reach it.
          const { ticket } = await apiFetch('/api/events/ticket', { method: 'POST', body: { client: PRESENCE_CLIENT }, schema: TicketSchema });
          return `/api/events?ticket=${encodeURIComponent(ticket)}`;
        },
        onEvent,
        onReconnect: () => {
          resumeDrawings();
          refetch();
        },
        resumed,
        signal: controller.signal,
      });
      // What nodes were doing may have changed while the stream was shut: each opening forgets it.
      forgetStatuses(queryClient);
      void openEventStream({
        path: '/api/node/events',
        onEvent,
        // A chat says when this stream is down (`stream-health.ts`).
        onHealth: nodeStreamHealth,
        onReconnect: () => {
          forgetStatuses(queryClient);
          refetch();
        },
        resumed,
        signal: controller.signal,
      });
    });
    return () => controller.abort();
    // Try now (a chat's "Connection lost" line) opens the streams again; they are `resumed`, so once open they read
    // what was missed and forget what nodes were doing, as a reconnect does (the `node.statuses` snapshot follows).
  }, [signedIn, active, retries]);
}
