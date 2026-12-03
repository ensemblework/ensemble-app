import { createParser, type EventSourceMessage } from 'eventsource-parser';
import { fetch } from 'expo/fetch';

import { useAuth } from '@/auth/auth-store';

import { config } from './config';

type StreamOptions = {
  /** Path on the API, e.g. `/api/node/events` or `/api/events?ticket=…`. */
  path: string | (() => Promise<string>);
  onEvent: (event: EventSourceMessage) => void;
  signal: AbortSignal;
};

/**
 * Server-sent events over `expo/fetch` streaming, with the bearer key in a
 * header (the browser `EventSource` cannot send headers). Reconnects with
 * backoff until `signal` aborts. After a reconnect, callers should refetch,
 * because events sent while offline are not replayed.
 *
 * Streams: `/api/events` (hub; needs a ticket from `POST /api/events/ticket`)
 * and `/api/node/events` (Node; pings every 25 s).
 */
export async function openEventStream({ path, onEvent, signal }: StreamOptions) {
  let attempt = 0;
  while (!signal.aborted) {
    try {
      const resolved = typeof path === 'function' ? await path() : path;
      const token = useAuth.getState().token;
      const response = await fetch(`${config.apiUrl}${resolved}`, {
        headers: { Accept: 'text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        signal,
      });
      if (!response.ok || !response.body) throw new Error(`Stream failed (${response.status})`);
      attempt = 0;
      const parser = createParser({ onEvent });
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parser.feed(decoder.decode(value, { stream: true }));
      }
    } catch {
      if (signal.aborted) return;
    }
    attempt += 1;
    await sleep(Math.min(30_000, 1_000 * 2 ** attempt), signal);
  }
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const id = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(id);
      resolve();
    });
  });
}
