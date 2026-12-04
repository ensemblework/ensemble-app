import { createParser, type EventSourceMessage } from 'eventsource-parser';
import { fetch } from 'expo/fetch';

import { useAuth } from '@/auth/auth-store';

import { config } from './config';
import { runEventStream, type StreamOptions } from './stream-reconnect';

/**
 * Server-sent events over `expo/fetch` streaming, with the bearer key in a
 * header (the browser `EventSource` cannot send headers). Reconnects with
 * backoff until `signal` aborts. A reconnect refetches via `onReconnect`,
 * because events sent while offline are not replayed.
 *
 * Streams: `/api/events` (hub; needs a ticket from `POST /api/events/ticket`)
 * and `/api/node/events` (Node; pings every 25 s).
 */
export function openEventStream(options: StreamOptions) {
  return runEventStream(options, {
    apiUrl: config.apiUrl,
    token: () => useAuth.getState().token,
    fetch: (url, init) => fetch(url, init),
    wait: sleep,
    openParser: (onEvent) => {
      const parser = createParser({ onEvent: (event: EventSourceMessage) => onEvent(event) });
      return { feed: (chunk) => parser.feed(chunk) };
    },
  });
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
