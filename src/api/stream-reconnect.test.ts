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

test('a stream that says nothing for too long is opened again, and that open refetches', async () => {
  const controller = new AbortController();
  let opens = 0;
  let cancelled = 0;
  const refetches: number[] = [];
  await runEventStream(
    {
      path: '/api/node/events',
      onEvent: () => undefined,
      onReconnect: () => {
        refetches.push(opens);
        controller.abort();
      },
      signal: controller.signal,
    },
    {
      apiUrl: 'https://api.example',
      token: () => 'ens_test',
      quietMs: 30,
      wait: async () => undefined,
      openParser: () => ({ feed: () => undefined }),
      fetch: async () => {
        opens += 1;
        // A half-open socket: headers came, then nothing, until the watchdog cancels the read.
        let release: (value: { done: boolean }) => void = () => undefined;
        return {
          ok: true,
          status: 200,
          body: {
            getReader: () => ({
              read: () => new Promise<{ done: boolean }>((resolve) => (release = resolve)),
              cancel: async () => {
                cancelled += 1;
                release({ done: true });
              },
            }),
          },
        };
      },
    },
  );
  expect(opens).toBe(2);
  expect(cancelled).toBe(1);
  expect(refetches).toEqual([2]);
});

test('streams opened again as the app comes back refetch on their first open', async () => {
  const controller = new AbortController();
  const refetches: number[] = [];
  await runEventStream(
    {
      path: '/api/node/events',
      onEvent: () => undefined,
      onReconnect: () => {
        refetches.push(1);
        controller.abort();
      },
      resumed: true,
      signal: controller.signal,
    },
    {
      apiUrl: 'https://api.example',
      token: () => 'ens_test',
      wait: async () => undefined,
      openParser: () => ({ feed: () => undefined }),
      fetch: async () => ({ ok: true, status: 200, body: bodyFrom('') as never }),
    },
  );
  expect(refetches).toEqual([1]);
});

test('pings keep a quiet stream open; only silence reopens it', async () => {
  const controller = new AbortController();
  let opens = 0;
  let fed = 0;
  await runEventStream(
    { path: '/api/node/events', onEvent: () => undefined, onReconnect: () => controller.abort(), signal: controller.signal },
    {
      apiUrl: 'https://api.example',
      token: () => 'ens_test',
      quietMs: 40,
      wait: async () => undefined,
      openParser: () => ({ feed: () => void (fed += 1) }),
      fetch: async () => {
        opens += 1;
        let sent = 0;
        let release: (value: { done: boolean; value?: Uint8Array }) => void = () => undefined;
        return {
          ok: true,
          status: 200,
          body: {
            getReader: () => ({
              // A ping every 20 ms, five times (each well inside the 40 ms limit), then silence.
              read: () =>
                new Promise<{ done: boolean; value?: Uint8Array }>((resolve) => {
                  release = resolve;
                  if (sent < 5) setTimeout(() => ((sent += 1), resolve({ done: false, value: new TextEncoder().encode('event: ping\ndata: {}\n\n') })), 20);
                }),
              cancel: async () => release({ done: true }),
            }),
          },
        };
      },
    },
  );
  expect(fed).toBe(5);
  expect(opens).toBe(2);
});

test('a first open refetches only when the streams are opened again (resumed), not on a fresh start', async () => {
  for (const resumed of [false, true]) {
    const controller = new AbortController();
    const refetches: number[] = [];
    await runEventStream(
      { path: '/api/node/events', onEvent: () => undefined, onReconnect: () => refetches.push(1), resumed, signal: controller.signal },
      {
        apiUrl: 'https://api.example',
        token: () => 'ens_test',
        wait: async () => undefined,
        openParser: () => ({ feed: () => controller.abort() }),
        fetch: async () => ({ ok: true, status: 200, body: bodyFrom('event: ping\ndata: {}\n\n') as never }),
      },
    );
    expect(refetches).toEqual(resumed ? [1] : []);
  }
});
