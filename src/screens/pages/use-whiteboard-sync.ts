import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { config } from '@/api/config';
import { liveDrawApi, type Refusal, type StoredElement } from '@/api/hub/drawing';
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
  page: null,
  refused: [],
  replaced: 0,
  unsent: 0,
  stopped: false,
  outboxFailed: false,
};
const none = () => () => {};

/** Mock mode keeps its unsent changes for as long as the app runs. */
let mockOutbox: Outbox | null = null;

/**
 * One whiteboard's `DrawingSync` while its screen is open: it loads the board, hears the hub stream's
 * `drawing.changed` notices, catches up when the app comes back to the front, and sends what waits when it
 * goes to the background or the screen closes. `scope` (account and server) is null until known.
 */
export function useWhiteboardSync(boardId: string, scope: string | null, handlers: SyncHandlers) {
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  const [sync, setSync] = useState<DrawingSync | null>(null);

  useEffect(() => {
    if (!scope) return;
    const next = new DrawingSync({
      boardId,
      scope,
      api: config.useMocks ? mockDrawApi : liveDrawApi,
      outbox: config.useMocks ? (mockOutbox ??= memoryOutbox()) : deviceOutbox,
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
    };
  }, [boardId, scope]);

  const snapshot = useSyncExternalStore(sync?.subscribe ?? none, sync?.getSnapshot ?? (() => EMPTY), sync?.getSnapshot ?? (() => EMPTY));
  return { sync, snapshot };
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

/** A short, non-reversible tag of the signed-in key (FNV-1a): outbox entries of one sign-in never reach another. */
export function keyTag(token: string | null): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < (token ?? '').length; i += 1) {
    hash ^= (token ?? '').charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** The outbox scope of this sign-in: the server and the key, known at once (offline too). */
export function drawingScope(apiUrl: string, token: string | null): string {
  return `${apiUrl}#${keyTag(token)}`;
}
