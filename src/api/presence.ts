import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { apiFetch } from './client';
import { config } from './config';

/**
 * "I am looking at this": the phone tells the server that a conversation is
 * open in front of the person, so what its agent or node asks meanwhile
 * waits there first (a minute) before it goes to Needs me. Used by an Agents
 * thread (`POST /api/agent/threads/:id/watch`) and a Node chat
 * (`POST /api/node/rooms/:id/watch`). The server keeps the mark 40 s; the
 * phone renews it every 15 s, as the web does, and says `open: false` as soon
 * as the person stops looking (the screen loses focus, the app leaves the
 * front, the screen goes). Pure timing here, tested in `presence.test.ts`.
 *
 * Marks are per client (`client`, made once per app launch), so the phone
 * closing a chat never clears the web's mark for it, and the reverse. One
 * client's opens and closes for a conversation reach the server in order:
 * each waits for the one before (given up after 10 s). The close when the app
 * leaves the front (`inactive` on the way to the background) drops the opens
 * still waiting and stops the one on its way, so it goes out at once, and an
 * open after it (a quick return) waits for it.
 */

const CLIENT_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** A random id for this app launch: 1 to 64 of `[A-Za-z0-9_-]`. */
export function newPresenceClient(random: () => number = Math.random): string {
  let id = 'phone-';
  for (let index = 0; index < 16; index += 1) id += CLIENT_CHARS[Math.floor(random() * CLIENT_CHARS.length)];
  return id;
}

/** This launch's presence id. */
export const PRESENCE_CLIENT = newPresenceClient();

/** A watch request that has not answered in this long is given up, so it never holds up that chat's later marks. */
export const WATCH_TIMEOUT_MS = 10_000;

type Post = (key: string, open: boolean, signal: AbortSignal) => Promise<unknown>;

type Line = {
  /** The last request in line for this conversation: the next one starts when it has finished. */
  tail: Promise<void>;
  /** Requests in line or on their way. */
  pending: number;
  /** The request on its way, stopped when the app leaves. */
  current: AbortController | null;
  /** Raised by the close when the app leaves: requests that waited before it are dropped. */
  generation: number;
};

/**
 * Sends one client's marks for each conversation (`key`) in order: a request
 * starts once the one before it for that conversation has finished, failed,
 * or been given up after `timeoutMs`.
 *
 * `now` (the close when the app leaves the front) still goes in line, as the
 * line's last request, but it does not wait behind what is queued: opens that
 * have not started are dropped, and the request on its way is stopped, so the
 * close goes out as soon as that one has settled. An open sent after it (a
 * quick return from Control Centre) waits for the close, so the two never
 * race. Stopping a request does not undo it if the server already received
 * it; the close, sent after it, then takes its place.
 */
export function orderedSender(post: Post, timeoutMs = WATCH_TIMEOUT_MS) {
  const lines = new Map<string, Line>();
  const lineOf = (key: string) => {
    let line = lines.get(key);
    if (!line) {
      line = { tail: Promise.resolve(), pending: 0, current: null, generation: 0 };
      lines.set(key, line);
    }
    return line;
  };

  function run(key: string, open: boolean, line: Line): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    line.current = controller;
    return post(key, open, controller.signal)
      .then(
        () => undefined,
        () => undefined,
      )
      .finally(() => {
        clearTimeout(timer);
        if (line.current === controller) line.current = null;
      });
  }

  function queue(key: string, line: Line, task: () => Promise<void> | undefined) {
    line.pending += 1;
    line.tail = line.tail.then(task).finally(() => {
      line.pending -= 1;
      if (line.pending === 0 && lines.get(key) === line) lines.delete(key);
    });
  }

  return (key: string, open: boolean, now = false): void => {
    const line = lineOf(key);
    if (now) {
      // Opens still waiting are dropped; the one on its way is stopped; the close is the line's last request.
      line.generation += 1;
      line.current?.abort();
      queue(key, line, () => run(key, open, line));
      return;
    }
    const generation = line.generation;
    queue(key, line, () => (generation === line.generation ? run(key, open, line) : undefined));
  };
}

const sendMark = orderedSender((path, open, signal) => apiFetch(path, { method: 'POST', body: { open, client: PRESENCE_CLIENT }, signal }));

/**
 * `POST <path> { open, client }` for a watch route, in order for that route.
 * Best effort: an error, or a 404 from a server without the route, changes
 * nothing on the phone.
 */
export function sendWatch(path: string, open: boolean, now = false): void {
  if (config.useMocks) return;
  sendMark(path, open, now);
}

/** How often the mark is renewed: the server keeps it 40 s. */
export const WATCH_RENEW_MS = 15_000;

/** The person is in front of the app only while it is `active`; `inactive` (Control Centre, the app switcher) is not looking. */
export function isLooking(state: AppStateStatus | string | null | undefined): boolean {
  // `unknown` only before the first state arrives at launch, with the screen already in front.
  return state === 'active' || state === 'unknown';
}

type Timers = {
  setInterval: (run: () => void, ms: number) => unknown;
  clearInterval: (id: unknown) => void;
};

const realTimers: Timers = {
  setInterval: (run, ms) => setInterval(run, ms),
  clearInterval: (id) => clearInterval(id as ReturnType<typeof setInterval>),
};

/**
 * The heartbeat for one conversation: `look(true)` sends `open: true` at
 * once and every 15 s; `look(false)` stops it and sends `open: false` once
 * (`now`: the app left the front, the close does not wait behind queued opens).
 * Saying the same thing twice sends nothing.
 */
export function presenceLoop(send: (open: boolean, now: boolean) => void, timers: Timers = realTimers) {
  let timer: unknown = null;
  return {
    look(on: boolean, now = false) {
      if (on === (timer !== null)) return;
      if (on) {
        send(true, false);
        timer = timers.setInterval(() => send(true, false), WATCH_RENEW_MS);
      } else {
        timers.clearInterval(timer);
        timer = null;
        send(false, now);
      }
    },
    get looking() {
      return timer !== null;
    },
  };
}

/**
 * Keeps the mark while this screen is focused and the app is in front:
 * `send(true)` at once and every 15 s, `send(false)` on blur, leaving and
 * unmount (in line), and at once when the app leaves `active`. `send` is
 * best effort.
 */
export function usePresence(id: string, send: (id: string, open: boolean, now: boolean) => void) {
  useFocusEffect(
    useCallback(() => {
      if (!id) return undefined;
      const loop = presenceLoop((open, now) => send(id, open, now));
      loop.look(isLooking(AppState.currentState));
      // Leaving `active` is leaving: on iOS the app passes through `inactive` on its way to the background, so the close goes at once.
      const sub = AppState.addEventListener('change', (state) => {
        const looking = isLooking(state);
        loop.look(looking, !looking);
      });
      return () => {
        sub.remove();
        loop.look(false);
      };
    }, [id, send]),
  );
}
