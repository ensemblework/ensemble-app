import { useEffect, useState } from 'react';
import { create } from 'zustand';

/**
 * Whether the Node event stream is open (`src/api/sse.ts` reports it; `live-events.ts` opens the stream). A chat
 * says "Connection lost. Reconnecting…" once it has been down for `STREAM_DOWN_NOTICE_MS`, and its activity lines
 * say "Reconnecting…", as Ensemble Node's web does (`lib/stream.ts`). Try now opens the streams again at once.
 */
export const STREAM_DOWN_NOTICE_MS = 4000;

type StreamHealth = {
  /** When the stream went down; null while it is open, or before it ever opened. */
  downSince: number | null;
  /** Bumped by Try now: the streams open again (`useLiveEvents` depends on it). */
  retries: number;
  up: () => void;
  down: () => void;
  retry: () => void;
};

export const useNodeStream = create<StreamHealth>((set, get) => ({
  downSince: null,
  retries: 0,
  up: () => {
    if (get().downSince !== null) set({ downSince: null });
  },
  down: () => {
    if (get().downSince === null) set({ downSince: Date.now() });
  },
  retry: () => set((state) => ({ retries: state.retries + 1 })),
}));

/** The stream report for `openEventStream`: open, or dropped (a failed connect, an error answer, a socket that ended). */
export function nodeStreamHealth(state: 'open' | 'down') {
  if (state === 'open') useNodeStream.getState().up();
  else useNodeStream.getState().down();
}

/** True once the Node stream has been down for `STREAM_DOWN_NOTICE_MS`. */
export function useStreamDown(): boolean {
  const since = useNodeStream((state) => state.downSince);
  // The moment `since` was found long enough ago: set by a timer, never read from the clock while rendering.
  const [noticed, setNoticed] = useState<number | null>(null);
  useEffect(() => {
    if (since === null) return;
    const timer = setTimeout(() => setNoticed(since), Math.max(0, since + STREAM_DOWN_NOTICE_MS - Date.now()));
    return () => clearTimeout(timer);
  }, [since]);
  return since !== null && noticed === since;
}
