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
 * each waits for the one before, except the close when the app goes to the
 * background, which goes at once (the app may not run again for a while).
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

/**
 * Sends one client's marks for each conversation (`key`) in order: a request
 * starts once the one before it for that conversation has finished, failed
 * or not. `now` skips the line (the close when the app goes to the background).
 */
export function orderedSender(post: (key: string, open: boolean) => Promise<unknown>) {
  const tails = new Map<string, Promise<void>>();
  return (key: string, open: boolean, now = false): void => {
    if (now) {
      void post(key, open).catch(() => undefined);
      return;
    }
    const next = (tails.get(key) ?? Promise.resolve()).then(() => post(key, open)).then(
      () => undefined,
      () => undefined,
    );
    tails.set(key, next);
    void next.then(() => {
      if (tails.get(key) === next) tails.delete(key);
    });
  };
}

const sendMark = orderedSender((path, open) => apiFetch(path, { method: 'POST', body: { open, client: PRESENCE_CLIENT } }));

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
 * (`now`: the app went to the background, the close skips the line).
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
 * `send(true)` at once and every 15 s, `send(false)` on blur, background,
 * leaving and unmount (the background's at once). `send` is best effort.
 */
export function usePresence(id: string, send: (id: string, open: boolean, now: boolean) => void) {
  useFocusEffect(
    useCallback(() => {
      if (!id) return undefined;
      const loop = presenceLoop((open, now) => send(id, open, now));
      loop.look(isLooking(AppState.currentState));
      const sub = AppState.addEventListener('change', (state) => loop.look(isLooking(state), state === 'background'));
      return () => {
        sub.remove();
        loop.look(false);
      };
    }, [id, send]),
  );
}
