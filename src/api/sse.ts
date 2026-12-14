import { createParser, type EventSourceMessage } from 'eventsource-parser';
import { fetch } from 'expo/fetch';

import { useAuth } from '@/auth/auth-store';

import { config } from './config';
import { runEventStream, type StreamOptions, type StreamResponse } from './stream-reconnect';

/**
 * Server-sent events over `expo/fetch` streaming, with the bearer key in a
 * header (the browser `EventSource` cannot send headers). Reconnects with
 * backoff until `signal` aborts. A reconnect refetches via `onReconnect`,
 * because events sent while offline are not replayed.
 *
 * Streams: `/api/events` (hub; needs a ticket from `POST /api/events/ticket`)
 * and `/api/node/events` (Node; pings every 25 s).
 */
export function openEventStream(options: StreamOptions & { onHealth?: (state: 'open' | 'down') => void }) {
  const { onHealth, ...stream } = options;
  return runEventStream(stream, {
    apiUrl: config.apiUrl,
    token: () => useAuth.getState().token,
    // Closed on purpose (the app went to the background, signed out): not "down".
    fetch: (url, init) => (onHealth ? watched(fetch(url, init) as Promise<StreamResponse>, init.signal, (state) => (state === 'open' || !stream.signal.aborted) && onHealth(state)) : fetch(url, init)),
    wait: sleep,
    openParser: (onEvent) => {
      const parser = createParser({ onEvent: (event: EventSourceMessage) => onEvent(event) });
      return { feed: (chunk) => parser.feed(chunk) };
    },
  });
}

/**
 * A connection that reports when it opens and when it ends (an error answer, a failed connect, a socket that closed).
 * A connection the stream itself ends (the quiet-stream watchdog in `stream-reconnect.ts` cancels its reader and aborts
 * it, then opens a new one at once) is not "down": that would flash "Connection lost" for a planned reopen.
 */
function watched(connecting: Promise<StreamResponse>, connection: AbortSignal, onHealth: (state: 'open' | 'down') => void): Promise<StreamResponse> {
  return connecting.then(
    (response) => {
      if (!response.ok || !response.body) {
        onHealth('down');
        return response;
      }
      onHealth('open');
      const body = response.body;
      return {
        ...response,
        ok: response.ok,
        status: response.status,
        body: {
          getReader: () => {
            // A reader's methods live on its prototype: each is passed on by hand, `cancel` too (the quiet-stream watchdog uses it).
            const reader = body.getReader() as ReturnType<typeof body.getReader> & { cancel?: (reason?: unknown) => Promise<void> };
            let cancelled = false;
            const ended = () => {
              if (!cancelled && !connection.aborted) onHealth('down');
            };
            return {
              cancel: (reason?: unknown) => {
                cancelled = true;
                return reader.cancel ? reader.cancel(reason) : Promise.resolve();
              },
              read: () =>
                reader.read().then(
                  (chunk) => {
                    if (chunk.done) ended();
                    return chunk;
                  },
                  (error: unknown) => {
                    ended();
                    throw error;
                  },
                ),
            };
          },
        },
      };
    },
    (error: unknown) => {
      onHealth('down');
      throw error;
    },
  );
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const onAbort = () => {
      clearTimeout(id);
      resolve();
    };
    const id = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}
