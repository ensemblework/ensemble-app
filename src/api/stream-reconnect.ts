/**
 * Reconnect policy for the hub and Node streams.
 *
 * The first successful open does not refetch: the queries have just loaded.
 * Any later open (the stream ended, or a connect failed) refetches, because
 * events sent while the socket was down are not replayed; so does the first
 * open of streams opened again as the app comes back to the front (`resumed`).
 * Backoff starts at 2s and caps at 30s. The API pings every 25 s, so a stream
 * that says nothing for `STREAM_QUIET_MS` is dead (a socket left half open by a
 * Wi-Fi to mobile switch) and is opened again, which refetches.
 */

/** A stream silent for longer than this (the API pings every 25 s) is opened again. */
export const STREAM_QUIET_MS = 65_000;

export type StreamState = { attempt: number; seenOpen: boolean };

export function initialStreamState(): StreamState {
  return { attempt: 0, seenOpen: false };
}

/** Delay before the next connect. `attempt` is 1 after the first drop. */
export function backoffMs(attempt: number): number {
  return Math.min(30_000, 1_000 * 2 ** attempt);
}

export function noteStreamOpen(state: StreamState): { state: StreamState; refetch: boolean } {
  const refetch = state.seenOpen || state.attempt > 0;
  return { state: { attempt: 0, seenOpen: true }, refetch };
}

export function noteStreamDrop(state: StreamState): { state: StreamState; delayMs: number } {
  const attempt = state.attempt + 1;
  return { state: { ...state, attempt }, delayMs: backoffMs(attempt) };
}

/** Apply an open to `state` and refetch when this open is a reconnect. */
export function onStreamConnected(state: StreamState, refetch: () => void): StreamState {
  const next = noteStreamOpen(state);
  if (next.refetch) refetch();
  return next.state;
}

type StreamBody = {
  getReader: () => {
    read: () => Promise<{ done: boolean; value?: Uint8Array }>;
    cancel?: () => Promise<void>;
  };
};

export type StreamResponse = {
  ok: boolean;
  status: number;
  body: StreamBody | null;
};

export type StreamEvent = { event?: string; data?: string };

export type StreamDeps = {
  fetch: (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<StreamResponse>;
  wait: (ms: number, signal: AbortSignal) => Promise<void>;
  token: () => string | null;
  apiUrl: string;
  /** One parser per connection. The app uses `eventsource-parser`; tests pass a fake. */
  openParser: (onEvent: (event: StreamEvent) => void) => { feed: (chunk: string) => void };
  /** How long a connection may say nothing before it is opened again (`STREAM_QUIET_MS`; tests pass less). */
  quietMs?: number;
};

export type StreamOptions = {
  /** Path on the API, e.g. `/api/node/events`, or a function that fetches a ticket first. */
  path: string | (() => Promise<string>);
  onEvent: (event: StreamEvent) => void;
  /** Called when a connection opens after a drop or a failed connect. */
  onReconnect?: () => void;
  /** Opened again as the app comes back to the front: its first open refetches too (events meanwhile are lost). */
  resumed?: boolean;
  signal: AbortSignal;
};

/**
 * Read one server-sent stream, reconnecting until `signal` aborts.
 * `expo/fetch` is injected so tests can run the loop without a socket.
 */
export async function runEventStream(options: StreamOptions, deps: StreamDeps): Promise<void> {
  let state: StreamState = options.resumed ? { attempt: 0, seenOpen: true } : initialStreamState();
  while (!options.signal.aborted) {
    // One connection: closed when the app stops listening, or when it has said nothing for too long.
    const connection = new AbortController();
    const stop = () => connection.abort();
    options.signal.addEventListener('abort', stop, { once: true });
    let cancel: (() => void) | null = null;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const heard = () => {
      clearTimeout(quiet);
      quiet = setTimeout(() => {
        connection.abort();
        cancel?.();
      }, deps.quietMs ?? STREAM_QUIET_MS);
    };
    try {
      heard();
      const resolved = typeof options.path === 'function' ? await options.path() : options.path;
      if (options.signal.aborted) return;
      const token = deps.token();
      const response = await deps.fetch(`${deps.apiUrl}${resolved}`, {
        headers: { Accept: 'text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        signal: connection.signal,
      });
      if (!response.ok || !response.body) throw new Error(`Stream failed (${response.status})`);
      state = onStreamConnected(state, () => options.onReconnect?.());
      if (options.signal.aborted) return;
      const parser = deps.openParser(options.onEvent);
      const reader = response.body.getReader();
      cancel = () => void reader.cancel?.().catch(() => undefined);
      const decoder = new TextDecoder();
      heard();
      for (;;) {
        if (options.signal.aborted || connection.signal.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;
        heard();
        if (value) parser.feed(decoder.decode(value, { stream: true }));
      }
    } catch {
      if (options.signal.aborted) return;
    } finally {
      clearTimeout(quiet);
      options.signal.removeEventListener('abort', stop);
    }
    if (options.signal.aborted) return;
    const dropped = noteStreamDrop(state);
    state = dropped.state;
    await deps.wait(dropped.delayMs, options.signal);
  }
}
