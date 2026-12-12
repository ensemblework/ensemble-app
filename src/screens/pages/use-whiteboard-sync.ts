import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { config } from '@/api/config';
import { liveDrawApi, type DrawingTarget, type Refusal, type StoredElement } from '@/api/hub/drawing';
import { watchDrawings } from '@/api/hub/drawing-notices';
import { memoryOutbox, type Outbox } from '@/api/hub/drawing-outbox';
import { deviceOutbox } from '@/api/hub/drawing-outbox-store';
import { DrawingSync, type SyncSnapshot } from '@/api/hub/drawing-sync';
import { mockDrawApi } from '@/mocks/whiteboards';

export type SyncHandlers = {
  onRemote?: (elements: StoredElement[]) => void;
  onReset?: (elements: StoredElement[]) => void;
  onRefused?: (refusals: Refusal[]) => void;
  lastInput?: () => 'pen' | 'pointer' | undefined;
};

const EMPTY: SyncSnapshot = {
  loaded: false,
  status: 'saved',
  reason: null,
  elements: [],
  seq: 0,
  document: null,
  background: 'none',
  page: null,
  refused: [],
  replaced: 0,
  unsent: 0,
  stopped: false,
  outboxFailed: false,
};
const none = () => () => {};

/** Mock mode and the web preview keep unsent changes for as long as the app runs. */
let memoryOnly: Outbox | null = null;

/** One whiteboard's `DrawingSync` while its screen is open (`useDrawingSync`). */
export function useWhiteboardSync(boardId: string, scope: string | null, handlers: SyncHandlers) {
  const target = useMemo<DrawingTarget>(() => ({ kind: 'whiteboard', id: boardId }), [boardId]);
  return useDrawingSync(target, scope, handlers);
}

/**
 * One drawing's `DrawingSync` while its screen is open (a whiteboard, or a page's ink): it loads the drawing,
 * hears the hub stream's `drawing.changed` notices, catches up when the app comes back to the front, and sends
 * what waits when it goes to the background or the screen closes. `scope` (account and server) is null until
 * known; `target` null keeps no sync at all (a page with drawings off).
 */
export function useDrawingSync(target: DrawingTarget | null, scope: string | null, handlers: SyncHandlers) {
  const sync = useDrawingSyncInstance(target, scope, handlers);
  const snapshot = useSyncExternalStore(sync?.subscribe ?? none, sync?.getSnapshot ?? (() => EMPTY), sync?.getSnapshot ?? (() => EMPTY));
  return { sync, snapshot };
}

/** The sync alone, for a screen that subscribes to only part of its snapshot (a page re-renders on its save status, not on every stroke). */
export function useDrawingSyncInstance(target: DrawingTarget | null, scope: string | null, handlers: SyncHandlers): DrawingSync | null {
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  const [sync, setSync] = useState<DrawingSync | null>(null);
  const kind = target?.kind ?? null;
  const id = target?.id ?? null;

  useEffect(() => {
    if (!scope || !kind || !id) return;
    const next = new DrawingSync({
      target: { kind, id },
      scope,
      api: config.useMocks ? mockDrawApi : liveDrawApi,
      // The web preview has no SQLite worker: it keeps unsent changes in memory, as mock mode does.
      outbox: config.useMocks || Platform.OS === 'web' ? (memoryOnly ??= memoryOutbox()) : deviceOutbox,
      onRemote: (elements) => latest.current.onRemote?.(elements),
      onReset: (elements) => latest.current.onReset?.(elements),
      onRefused: (refusals) => latest.current.onRefused?.(refusals),
      lastInput: () => latest.current.lastInput?.(),
    });
    setSync(next);
    void next.load();
    const unwatch = watchDrawings(next);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') next.resume();
      else if (state === 'background') void next.flush();
    });
    return () => {
      unwatch();
      appState.remove();
      // What waits is sent now; anything still unsent stays in the outbox for the next time.
      void next.flush().finally(() => next.dispose());
      setSync((current) => (current === next ? null : current));
    };
  }, [kind, id, scope]);

  return sync;
}

/** Resolves true once the sync has nothing unsent and nothing in flight; false if saving stops or `ms` pass first. */
export function whenSaved(sync: DrawingSync, ms = 15_000): Promise<boolean> {
  return new Promise((resolve) => {
    let unsubscribe = () => {};
    let done = false;
    const finish = (saved: boolean) => {
      if (done) return;
      done = true;
      unsubscribe();
      clearTimeout(timer);
      resolve(saved);
    };
    const check = () => {
      const { status } = sync.getSnapshot();
      if (status === 'saved') finish(true);
      else if (status === 'failed' || status === 'off') finish(false);
    };
    const timer = setTimeout(() => finish(false), ms);
    unsubscribe = sync.subscribe(check);
    check();
  });
}

/**
 * The outbox scope: the server and the account. Unsent changes survive signing in again to the same account (a
 * 401 when the key was revoked elsewhere); another account never sees them. A deliberate sign-out forgets them.
 */
export function drawingScope(apiUrl: string, accountId: string): string {
  return `${apiUrl}#${accountId}`;
}
