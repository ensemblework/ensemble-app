import { backoffMs, initialStreamState, noteStreamDrop, noteStreamOpen, onStreamConnected, runEventStream } from './stream-reconnect';

function bodyFrom(text: string): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });
}

test('backoff grows from 2s and caps at 30s', () => {
  let state = initialStreamState();
  const delays: number[] = [];
  for (let i = 0; i < 8; i += 1) {
    const dropped = noteStreamDrop(state);
    delays.push(dropped.delayMs);
    state = dropped.state;
  }
  expect(delays[0]).toBe(2_000);
  expect(delays[1]).toBe(4_000);
  expect(delays[2]).toBe(8_000);
  expect(delays.at(-1)).toBe(30_000);
  expect(backoffMs(1)).toBe(2_000);
});

test('the first open does not refetch, and a reconnect does', () => {
  const calls: string[] = [];
  let state = onStreamConnected(initialStreamState(), () => calls.push('refetch'));
  expect(calls).toEqual([]);
  state = noteStreamDrop(state).state;
  state = onStreamConnected(state, () => calls.push('refetch'));
  expect(calls).toEqual(['refetch']);
  expect(noteStreamOpen(state).refetch).toBe(true);
});

test('a dropped stream refetches when it opens again', async () => {
  const controller = new AbortController();
  let opens = 0;
  const refetches: number[] = [];
  const waits: number[] = [];
  await runEventStream(
    {
      path: '/api/node/events',
      onEvent: () => undefined,
      onReconnect: () => {
        refetches.push(1);
        controller.abort();
      },
      signal: controller.signal,
    },
    {
      apiUrl: 'https://api.example',
      token: () => 'ens_test',
      wait: async (ms) => {
        waits.push(ms);
      },
      openParser: () => ({ feed: () => undefined }),
      fetch: async () => {
        opens += 1;
        return { ok: true, status: 200, body: bodyFrom('event: ping\ndata: {}\n\n') };
      },
    },
  );
  expect(opens).toBe(2);
  expect(refetches).toEqual([1]);
  expect(waits).toEqual([2_000]);
});

test('a failed connect refetches on the next open', async () => {
  const controller = new AbortController();
  let opens = 0;
  let refetches = 0;
  await runEventStream(
    {
      path: '/api/node/events',
      onEvent: () => undefined,
      onReconnect: () => {
        refetches += 1;
        controller.abort();
      },
      signal: controller.signal,
    },
    {
      apiUrl: 'https://api.example',
      token: () => null,
      wait: async () => undefined,
      openParser: () => ({ feed: () => undefined }),
      fetch: async () => {
        opens += 1;
        if (opens === 1) return { ok: false, status: 503, body: null };
        return { ok: true, status: 200, body: bodyFrom('') };
      },
    },
  );
  expect(opens).toBe(2);
  expect(refetches).toBe(1);
});
