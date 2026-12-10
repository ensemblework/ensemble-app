import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { orderedSender, PRESENCE_CLIENT, WATCH_TIMEOUT_MS } from '../presence';

/**
 * Who may draw on a whiteboard (ensemblework/ensemble, `drawings/whiteboard-live.ts`): up to five people at once.
 * A screen with the board open says so (`POST /api/whiteboards/:id/watch`) at once and every `renewMs` while it is
 * in front, asking to edit; the answer says whether this person holds a place. Writes from someone without one are
 * refused (409 `editor_place`) and wait in the outbox. The web does the same (`components/whiteboard/live.ts`).
 */

const PersonSchema = z
  .object({ accountId: z.string(), name: z.string(), initials: z.string().optional(), color: z.string().optional(), editing: z.boolean(), waiting: z.boolean().optional() })
  .loose();
/** Someone on the board: drawing (`editing`) or watching, with the colour the board gave them. */
export type BoardPerson = z.infer<typeof PersonSchema>;
export const WatchAnswerSchema = z
  .object({ editing: z.boolean(), limit: z.number(), renewMs: z.number(), expiresMs: z.number().optional(), screens: z.number().optional(), people: z.array(PersonSchema) })
  .loose();
export type WatchAnswer = z.infer<typeof WatchAnswerSchema>;
/** `drawing.watchers`: who is on a board changed. Only the board's own screens hear it. */
const WatchersFrameSchema = z
  .object({ kind: z.literal('whiteboard'), id: z.string(), limit: z.number().optional(), screens: z.number().optional(), people: z.array(PersonSchema) })
  .loose();

export type WatchState = {
  /** The first answer arrived (or the server could not be reached): whether this person may draw is known. */
  joined: boolean;
  editing: boolean;
  limit: number;
  /** How many people draw now. */
  drawing: number;
  /** Screens on the board, this one included (0 until the first answer): this screen's frames go out only above 1. */
  screens: number;
  /** People on the board: drawing first, then watching. */
  people: readonly BoardPerson[];
};

export const RENEW_MS = 15_000;
/** A save refused for want of a place asks for one again at most this often. */
export const ASK_AGAIN_MS = 5_000;
const START: WatchState = { joined: false, editing: false, limit: 5, drawing: 0, screens: 0, people: [] };

type Post = (body: { open: boolean; edit: boolean }, signal: AbortSignal) => Promise<WatchAnswer | void>;
type Timers = { set: (run: () => void, ms: number) => unknown; clear: (handle: unknown) => void };

/** `POST /api/whiteboards/:id/watch {client, open, edit}`. Mock mode always holds a place. */
export function postWatch(id: string): Post {
  return (body, signal) => {
    if (config.useMocks) return Promise.resolve({ editing: body.open && body.edit, limit: 5, renewMs: RENEW_MS, people: [] });
    return apiFetch(`/api/whiteboards/${encodeURIComponent(id)}/watch`, { method: 'POST', body: { client: PRESENCE_CLIENT, ...body }, schema: WatchAnswerSchema, signal });
  };
}

/** The words for a board whose places are all taken: who draws, as the web says it (`components/whiteboard/live.ts`). */
export function fullBoardLine(state: Pick<WatchState, 'limit' | 'people'>): string {
  const drawing = state.people.filter((person) => person.editing).map((person) => person.name);
  const names = drawing.length <= 1 ? drawing.join('') : `${drawing.slice(0, -1).join(', ')} and ${drawing.at(-1)}`;
  return `${state.limit} people are drawing on this whiteboard${names ? `: ${names}` : ''}. You can watch, and you can draw once one of them leaves.`;
}

/** Who else draws on the board, for VoiceOver ("Eda Stone is drawing"), or null when nobody does. */
export function othersDrawingLine(people: readonly BoardPerson[], me: string | null): string | null {
  const names = people.filter((person) => person.editing && person.accountId !== me).map((person) => person.name);
  if (!names.length) return null;
  if (names.length === 1) return `${names[0]} is drawing`;
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} and ${names.at(-1)} are drawing`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} others are drawing`;
}

/** Screens of each board open in this launch: they share one client id, so only the last to close leaves. */
const openHere = new Map<string, number>();

/**
 * One screen's watch of one board. `start()` while the screen is in front (focused, the app active); `stop()` when it
 * is not, after its last change has been sent (a write after the leave would be refused). Opens and the leave go
 * out in order (`orderedSender`), so a renewal on its way never lands after the leave.
 */
export class BoardWatch {
  private state: WatchState = START;
  private readonly listeners = new Set<() => void>();
  private timer: unknown = null;
  private running = false;
  private renewMs = RENEW_MS;
  private lastAsk = Number.NEGATIVE_INFINITY;
  private wantsEdit: boolean;
  private readonly send: (key: string, open: boolean, now?: boolean) => void;
  private readonly timers: Timers;
  private readonly now: () => number;

  constructor(
    private readonly options: {
      boardId: string;
      post: Post;
      /** Whether this screen asks to draw (not on an archived board); `setWantsEdit` changes it. */
      wantsEdit: boolean;
      timers?: Timers;
      now?: () => number;
      timeoutMs?: number;
    },
  ) {
    this.timers = options.timers ?? { set: (run, ms) => setTimeout(run, ms), clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>) };
    this.now = options.now ?? Date.now;
    this.wantsEdit = options.wantsEdit;
    this.send = orderedSender((_key, open, signal) => (open ? this.open(signal) : this.options.post({ open: false, edit: false }, signal)), options.timeoutMs ?? WATCH_TIMEOUT_MS);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = (): WatchState => this.state;

  private set(next: WatchState): void {
    this.state = next;
    for (const listener of this.listeners) listener();
  }

  private async open(signal: AbortSignal): Promise<void> {
    try {
      const answer = await this.options.post({ open: true, edit: this.wantsEdit }, signal);
      if (!this.running || !answer) return;
      this.renewMs = answer.renewMs || RENEW_MS;
      this.set({
        joined: true,
        editing: answer.editing,
        limit: answer.limit,
        drawing: answer.people.filter((person) => person.editing).length,
        screens: answer.screens ?? this.state.screens,
        people: answer.people,
      });
    } catch {
      // Offline, or the server restarted: the next renewal asks again; saving waits in the outbox meanwhile.
      if (this.running && !this.state.joined) this.set({ ...this.state, joined: true, editing: this.wantsEdit });
    } finally {
      this.schedule();
    }
  }

  private schedule(): void {
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = this.running ? this.timers.set(() => this.renew(), this.renewMs) : null;
  }

  /** The screen is in front: open the board on it and keep it open. */
  start(): void {
    if (this.running) return;
    this.running = true;
    openHere.set(this.options.boardId, (openHere.get(this.options.boardId) ?? 0) + 1);
    this.renew();
  }

  /** Ask at once (who may draw changed, or this screen's wish to draw did). */
  renew(): void {
    if (!this.running) return;
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null;
    this.send(this.options.boardId, true);
  }

  /** The screen's wish to draw changed (the board was archived or restored): said at once. */
  setWantsEdit(wantsEdit: boolean): void {
    if (wantsEdit === this.wantsEdit) return;
    this.wantsEdit = wantsEdit;
    this.renew();
  }

  /**
   * A `drawing.watchers` frame from the hub stream: who is on the board, how many screens, and whether this person
   * holds a place now (`me`, the signed-in account; unknown leaves that as it was). Other boards' frames are skipped.
   */
  watchers(data: unknown, me: string | null): void {
    if (!this.running) return;
    const parsed = WatchersFrameSchema.safeParse(data);
    if (!parsed.success || parsed.data.id !== this.options.boardId) return;
    const { people, screens, limit } = parsed.data;
    const mine = me === null ? undefined : people.find((person) => person.accountId === me);
    this.set({
      joined: me === null ? this.state.joined : true,
      editing: me === null ? this.state.editing : Boolean(mine?.editing),
      limit: limit ?? this.state.limit,
      drawing: people.filter((person) => person.editing).length,
      screens: screens ?? this.state.screens,
      people,
    });
  }

  /** A save was refused for want of a place: ask for one again, at most every ASK_AGAIN_MS. */
  askAgain(): void {
    if (!this.running || this.now() - this.lastAsk < ASK_AGAIN_MS) return;
    this.lastAsk = this.now();
    this.renew();
  }

  /**
   * The screen is no longer in front (call it after its last change was sent): the board is left, unless another
   * screen of this launch still has it open, and this screen no longer counts as drawing, so a place given on its
   * return resumes saving.
   */
  stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null;
    const left = (openHere.get(this.options.boardId) ?? 1) - 1;
    if (left > 0) openHere.set(this.options.boardId, left);
    else {
      openHere.delete(this.options.boardId);
      this.send(this.options.boardId, false, true);
    }
    // Nothing more goes out from this screen, nobody is counted as here, and whether it may draw is unknown until
    // it opens the board again (so the board does not read as full while it is away).
    if (this.state.joined || this.state.editing || this.state.screens) this.set({ ...this.state, joined: false, editing: false, screens: 0 });
  }
}

/** For tests: forget which boards this launch has open. */
export function forgetOpenBoardsForTests(): void {
  openHere.clear();
}
