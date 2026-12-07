import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

/**
 * "I am looking at this": the phone tells the server that a conversation is
 * open in front of the person, so what its agent or node asks meanwhile
 * waits there first (a minute) before it goes to Needs me. Used by an Agents
 * thread (`POST /api/agent/threads/:id/watch`) and a Node chat
 * (`POST /api/node/rooms/:id/watch`). The server keeps the mark 40 s; the
 * phone renews it every 15 s, as the web does, and says `open: false` as soon
 * as the person stops looking (the screen loses focus, the app leaves the
 * front, the screen goes). Pure timing here, tested in `presence.test.ts`.
 */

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
 * once and every 15 s; `look(false)` stops it and sends `open: false` once.
 * Saying the same thing twice sends nothing.
 */
export function presenceLoop(send: (open: boolean) => void, timers: Timers = realTimers) {
  let timer: unknown = null;
  return {
    look(on: boolean) {
      if (on === (timer !== null)) return;
      if (on) {
        send(true);
        timer = timers.setInterval(() => send(true), WATCH_RENEW_MS);
      } else {
        timers.clearInterval(timer);
        timer = null;
        send(false);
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
 * leaving and unmount. `send` is best effort (errors ignored).
 */
export function usePresence(id: string, send: (id: string, open: boolean) => void) {
  useFocusEffect(
    useCallback(() => {
      if (!id) return undefined;
      const loop = presenceLoop((open) => send(id, open));
      loop.look(isLooking(AppState.currentState));
      const sub = AppState.addEventListener('change', (state) => loop.look(isLooking(state)));
      return () => {
        sub.remove();
        loop.look(false);
      };
    }, [id, send]),
  );
}
