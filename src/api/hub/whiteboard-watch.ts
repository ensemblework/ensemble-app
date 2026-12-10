import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { PRESENCE_CLIENT } from '../presence';

/**
 * Who may draw on a whiteboard (ensemblework/ensemble, `drawings/whiteboard-live.ts`): up to five people at once.
 * A screen with the board open says so (`POST /api/whiteboards/:id/watch`) at once and every `renewMs` while it is,
 * asking to edit; the answer says whether this person holds a place. Writes from someone without one are refused
 * (409 `editor_place`) and wait in the outbox. The web does the same (`components/whiteboard/live.ts`).
 */

const PersonSchema = z.object({ accountId: z.string(), name: z.string(), editing: z.boolean(), waiting: z.boolean().optional() }).loose();
export const WatchAnswerSchema = z
  .object({ editing: z.boolean(), limit: z.number(), renewMs: z.number(), expiresMs: z.number().optional(), screens: z.number().optional(), people: z.array(PersonSchema) })
  .loose();
export type WatchAnswer = z.infer<typeof WatchAnswerSchema>;

export type WatchState = {
  /** The first answer arrived: whether this person may draw is known. */
  joined: boolean;
  editing: boolean;
  limit: number;
  /** How many people draw now. */
  drawing: number;
};

const RENEW_MS = 15_000;
const START: WatchState = { joined: false, editing: false, limit: 5, drawing: 0 };

/** `POST /api/whiteboards/:id/watch {client, open, edit}`. Mock mode always holds a place. */
export async function watchWhiteboard(id: string, body: { open: boolean; edit: boolean }): Promise<WatchAnswer> {
  if (config.useMocks) return { editing: body.open && body.edit, limit: 5, renewMs: RENEW_MS, people: [] };
  return apiFetch(`/api/whiteboards/${encodeURIComponent(id)}/watch`, { method: 'POST', body: { client: PRESENCE_CLIENT, ...body }, schema: WatchAnswerSchema });
}

/** The words for a board whose places are all taken. */
export function fullBoardLine(state: Pick<WatchState, 'limit'>): string {
  return `${state.limit} people are drawing on this whiteboard. You can draw once one of them leaves.`;
}

/**
 * Keeps this screen on the board while it is open and the app is in front: asks for a place when `wantsEdit`,
 * renews, and leaves when it closes or the app goes to the background (iOS keeps no timers there; the server
 * lets a watch lapse after `expiresMs` anyway). `renew()` asks again at once (a write was refused for want of a place).
 */
export function useWhiteboardWatch(boardId: string, wantsEdit: boolean): WatchState & { renew: () => void } {
  const [state, setState] = useState<WatchState>(START);
  const wants = useRef(wantsEdit);
  useLayoutEffect(() => {
    wants.current = wantsEdit;
  });
  const renewRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let renewMs = RENEW_MS;
    let active = AppState.currentState !== 'background';
    const renew = async () => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (stopped || !active) return;
      try {
        const answer = await watchWhiteboard(boardId, { open: true, edit: wants.current });
        if (stopped) return;
        renewMs = answer.renewMs || RENEW_MS;
        setState({ joined: true, editing: answer.editing, limit: answer.limit, drawing: answer.people.filter((person) => person.editing).length });
      } catch {
        // Offline, or the server restarted: the next renewal asks again; saving waits in the outbox meanwhile.
        if (!stopped) setState((now) => (now.joined ? now : { ...now, joined: true, editing: wants.current }));
      }
      if (!stopped && active) timer = setTimeout(() => void renew(), renewMs);
    };
    const leave = () => void watchWhiteboard(boardId, { open: false, edit: false }).catch(() => undefined);
    renewRef.current = () => void renew();
    void renew();
    const subscription = AppState.addEventListener('change', (next) => {
      const on = next !== 'background';
      if (on === active) return;
      active = on;
      if (on) void renew();
      else {
        if (timer) clearTimeout(timer);
        timer = null;
        leave();
      }
    });
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      subscription.remove();
      leave();
    };
  }, [boardId]);

  // Asking to edit changed (archived, restored): say so at once.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    renewRef.current();
  }, [wantsEdit]);

  return { ...state, renew: () => renewRef.current() };
}
