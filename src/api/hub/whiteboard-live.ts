import type { CanvasCursor, CanvasStroke, LiveStrokeElement } from '@/dom/whiteboard/live-ink';

import { apiFetch } from '../client';
import { config } from '../config';
import type { BoardPerson, WatchState } from './whiteboard-watch';

/**
 * Live collaboration on a whiteboard, the phone's copy of the web's (ensemblework/ensemble,
 * apps/hub-web/components/whiteboard/live.ts). While another screen is on the board, this person's pointer and
 * stroke in progress go out (`POST /api/whiteboards/:id/pointer`, `…/live`), throttled; other people's arrive as
 * `drawing.pointer` and `drawing.live` frames on the hub stream, which only the board's own screens hear (the
 * stream names its screen with the same client id as the watch). Strokes in progress are only drawn over the
 * canvas: never added to the scene or saved. Each leaves when its finished element arrives through the sync.
 * Who is on the board, and whether this person holds a place, stays with `BoardWatch`.
 */

export type LivePointer = { x: number; y: number; tool: 'pointer' | 'laser'; down: boolean };
/** Another screen's pointer, keyed by `accountId:client`. */
export type LiveCursor = LivePointer & { accountId: string; at: number };
/** Another person's stroke in progress, keyed by `accountId:client:stroke`. */
export type LiveStroke = { key: string; accountId: string; element: LiveStrokeElement; done: boolean; at: number };
/** The stroke this person is drawing (Excalidraw's freedraw fields). */
export type DrawnStroke = Omit<LiveStrokeElement, 'pressures'> & { pressures?: number[] };
/** What the canvas reports of it: the points (and pressures) from `from` on, since its last report. */
export type DrawnPart = DrawnStroke & { from: number };

type StrokeFrame = Omit<DrawnStroke, 'pressures'> & { pressures?: number[]; from: number; done: boolean };

export type LiveApi = {
  pointer: (body: { client: string; pointer: LivePointer }) => Promise<unknown>;
  live: (body: { client: string; stroke: StrokeFrame; pointer?: { x: number; y: number } }) => Promise<unknown>;
};

/** A frame not answered by then is given up, so the next one can go. */
export const FRAME_TIMEOUT_MS = 5_000;

export type LiveState = {
  /** Other screens' pointers, by `accountId:client`. */
  pointers: ReadonlyMap<string, LiveCursor>;
  strokes: readonly LiveStroke[];
  /** The session ended: nothing more goes out from this screen. */
  signedOut: boolean;
};

/** At most this often a pointer goes out (about twelve a second). */
export const POINTER_MS = 80;
/** A stroke in progress goes out about ten times a second. */
export const LIVE_MS = 100;
/** A stroke whose sender went quiet is dropped; one finished whose element has not arrived, a little later. */
export const STROKE_IDLE_MS = 3_000;
export const STROKE_DONE_MS = 6_000;
/** The most points in one frame (the server refuses more). */
export const FRAME_POINTS_MAX = 600;
/** The most points a stroke in progress grows to (sent, and taken here); the finished element brings the rest. */
export const LIVE_STROKE_POINTS_MAX = 4_000;
/** A cursor that has not moved for this long is dropped (a screen reloaded or closed leaves one behind). */
export const CURSOR_IDLE_MS = 60_000;
const SWEEP_MS = 1_000;

/** `POST …/pointer` and `…/live`, each given up after FRAME_TIMEOUT_MS. Mock mode has nobody else on the board, so nothing is sent. */
export function liveApi(boardId: string): LiveApi {
  const path = `/api/whiteboards/${encodeURIComponent(boardId)}`;
  const post = (route: string, body: unknown) => {
    if (config.useMocks) return Promise.resolve();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FRAME_TIMEOUT_MS);
    return apiFetch(`${path}/${route}`, { method: 'POST', body, signal: controller.signal }).finally(() => clearTimeout(timer));
  };
  return { pointer: (body) => post('pointer', body), live: (body) => post('live', body) };
}

type Timers = { set: (run: () => void, ms: number) => unknown; clear: (handle: unknown) => void };
type Watch = { getState(): WatchState; subscribe(listener: () => void): () => void; askAgain(): void; watchers(data: unknown, me: string | null): void };

const EMPTY_POINTERS: ReadonlyMap<string, LiveCursor> = new Map();
const START: LiveState = { pointers: EMPTY_POINTERS, strokes: [], signedOut: false };

export class BoardLive {
  private state: LiveState = START;
  private readonly listeners = new Set<() => void>();
  private readonly timers: Timers;
  private readonly now: () => number;
  private running = false;
  private unwatch: (() => void) | null = null;
  private people: readonly BoardPerson[] | null = null;
  private sweepTimer: unknown = null;
  private pointerTimer: unknown = null;
  private liveTimer: unknown = null;
  private pendingPointer: LivePointer | null = null;
  private lastPointerAt = Number.NEGATIVE_INFINITY;
  private lastLiveAt = Number.NEGATIVE_INFINITY;
  /** One pointer frame and one live frame on their way at a time: the next carries everything since. */
  private pointerInFlight = false;
  private liveInFlight = false;
  private outgoing: { id: string; sent: number; stroke: DrawnStroke & { pressures: number[] }; done: boolean } | null = null;
  /** The signed-in account; null until it is known (`setMe`). */
  private me: string | null = null;

  constructor(
    private readonly options: {
      boardId: string;
      /** This screen's client id: the watch's, and the stream's. */
      client: string;
      api: LiveApi;
      watch: Watch;
      timers?: Timers;
      now?: () => number;
    },
  ) {
    this.timers = options.timers ?? { set: (run, ms) => setTimeout(run, ms), clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>) };
    this.now = options.now ?? Date.now;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = (): LiveState => this.state;

  /** Who is signed in: their own frames are skipped, and whether they hold a place is read from `drawing.watchers`. */
  setMe(me: string | null): void {
    this.me = me;
  }

  private set(next: Partial<LiveState>): void {
    this.state = { ...this.state, ...next };
    for (const listener of this.listeners) listener();
  }

  /** The screen is in front with the board open: frames are heard and sent (with the watch's `start`). */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.unwatch = this.options.watch.subscribe(() => this.watchChanged());
    this.watchChanged();
    this.scheduleSweep();
  }

  /** The screen is no longer in front: nothing goes out, and what others were doing is forgotten until it is back. */
  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.unwatch?.();
    this.unwatch = null;
    this.people = null;
    for (const timer of [this.sweepTimer, this.pointerTimer, this.liveTimer]) if (timer !== null) this.timers.clear(timer);
    this.sweepTimer = this.pointerTimer = this.liveTimer = null;
    this.pendingPointer = null;
    this.outgoing = null;
    if (this.state.pointers.size || this.state.strokes.length) this.set({ pointers: EMPTY_POINTERS, strokes: [] });
  }

  private watchChanged(): void {
    const { people } = this.options.watch.getState();
    if (people === this.people) return;
    this.people = people;
    const next = this.keepPresent(people);
    if (next.pointers || next.strokes) this.set(next);
  }

  /** This person holds a place, and another screen is on the board to hear this one's frames. */
  private heard(): boolean {
    const watch = this.options.watch.getState();
    return watch.editing && watch.screens > 1 && !this.state.signedOut;
  }

  /** Whether this screen's pointer and strokes go out now: the canvas reports them only then. */
  sharing(): boolean {
    return this.running && this.heard();
  }

  /**
   * This person's pointer moved (scene coordinates). Sent at most every `POINTER_MS` with the latest position, and
   * only while another screen is on the board; a stroke in progress carries it instead.
   */
  pointer(pointer: LivePointer): void {
    if (!this.running || this.outgoing || !this.heard()) return;
    this.pendingPointer = pointer;
    this.schedulePointer();
  }

  private schedulePointer(): void {
    if (this.pointerTimer !== null || this.pointerInFlight || !this.pendingPointer) return;
    const wait = Math.max(0, POINTER_MS - (this.now() - this.lastPointerAt));
    this.pointerTimer = this.timers.set(() => {
      this.pointerTimer = null;
      const next = this.pendingPointer;
      this.pendingPointer = null;
      if (!next || !this.running || this.outgoing || !this.heard()) return;
      this.lastPointerAt = this.now();
      this.pointerInFlight = true;
      void this.options.api
        .pointer({ client: this.options.client, pointer: next })
        .catch((error: unknown) => this.refused(error))
        .finally(() => {
          this.pointerInFlight = false;
          // The latest position that came meanwhile goes next.
          if (this.running) this.schedulePointer();
        });
    }, wait);
  }

  /**
   * The stroke being drawn grew (the points from `part.from` on), or ended: null. It goes out as it is drawn, about
   * ten times a second. A part that does not follow on from what is here starts the stroke again from it.
   */
  drawing(part: DrawnPart | null): void {
    if (!this.running || !this.options.watch.getState().editing) return;
    if (!part) {
      if (this.outgoing) {
        this.outgoing.done = true;
        this.flushLive();
      }
      return;
    }
    const { from, ...fields } = part;
    const current = this.outgoing;
    if (current && current.id === part.id && from <= current.stroke.points.length) {
      const points = [...current.stroke.points.slice(0, from), ...part.points];
      const whole = current.stroke.pressures.length >= from && (part.pressures?.length ?? 0) === part.points.length;
      current.stroke = { ...fields, points, pressures: whole ? [...current.stroke.pressures.slice(0, from), ...(part.pressures ?? [])] : [] };
      current.sent = Math.min(current.sent, points.length);
    } else {
      if (current) {
        current.done = true;
        this.flushLive();
      }
      // A new stroke, from its first point (a part from further on is a stroke this screen joined late: dropped).
      if (from !== 0) return;
      this.outgoing = { id: part.id, sent: 0, stroke: { ...fields, pressures: part.pressures ?? [] }, done: false };
    }
    this.scheduleLive();
  }

  /** The next live frame: LIVE_MS after the last one went, and only once the one on its way has been answered. */
  private scheduleLive(): void {
    if (this.liveTimer !== null || this.liveInFlight || !this.outgoing) return;
    this.liveTimer = this.timers.set(() => this.flushLive(), Math.max(0, LIVE_MS - (this.now() - this.lastLiveAt)));
  }

  private flushLive(): void {
    if (this.liveTimer !== null) this.timers.clear(this.liveTimer);
    this.liveTimer = null;
    const outgoing = this.outgoing;
    if (!outgoing || !this.running || this.liveInFlight) return;
    // Alone on the board: nothing goes out, and nothing counts as sent, so someone arriving mid-stroke gets it all
    // (from the canvas's next report).
    if (!this.heard()) {
      if (outgoing.done || !this.options.watch.getState().editing) this.outgoing = null;
      return;
    }
    const { stroke } = outgoing;
    // Past the cap nothing more goes out (receivers would drop it): only the end, so the stroke waits for its element.
    const end = Math.min(stroke.points.length, LIVE_STROKE_POINTS_MAX, outgoing.sent + FRAME_POINTS_MAX);
    const points = stroke.points.slice(outgoing.sent, end);
    // Nothing new: the next part the canvas reports starts the timer again.
    if (!points.length && !outgoing.done) return;
    const pressures = stroke.pressures.length === stroke.points.length ? stroke.pressures.slice(outgoing.sent, end) : undefined;
    const from = outgoing.sent;
    outgoing.sent = end;
    const more = outgoing.sent < Math.min(stroke.points.length, LIVE_STROKE_POINTS_MAX);
    const done = outgoing.done && !more;
    const last = points.at(-1);
    this.lastLiveAt = this.now();
    this.liveInFlight = true;
    void this.options.api
      .live({
        client: this.options.client,
        stroke: {
          id: stroke.id,
          from,
          x: stroke.x,
          y: stroke.y,
          points,
          ...(pressures && pressures.length === points.length ? { pressures } : {}),
          simulatePressure: stroke.simulatePressure,
          strokeColor: stroke.strokeColor,
          strokeWidth: stroke.strokeWidth,
          opacity: stroke.opacity,
          done,
        },
        ...(last ? { pointer: { x: stroke.x + last[0], y: stroke.y + last[1] } } : {}),
      })
      .catch((error: unknown) => this.refused(error))
      .finally(() => {
        this.liveInFlight = false;
        if (this.running) this.scheduleLive();
      });
    if (done) this.outgoing = null;
  }

  /**
   * A frame the server refused. For want of a place or a watch (the server restarted, the watch lapsed): ask again.
   * The session ended (401): nothing more goes out from this screen.
   */
  private refused(error: unknown): void {
    const status = (error as { status?: unknown } | null)?.status;
    if (status === 401) {
      this.outgoing = null;
      this.set({ signedOut: true });
    } else if (status === 409) this.options.watch.askAgain();
  }

  /** A frame from the hub stream: `drawing.watchers`, `drawing.pointer` or `drawing.live`. Other boards' are skipped. */
  frame(event: string, data: unknown): void {
    if (!this.running || !data || typeof data !== 'object') return;
    const row = data as Record<string, unknown>;
    if (row.kind !== 'whiteboard' || row.id !== this.options.boardId) return;
    const me = this.me;
    if (event === 'drawing.watchers') {
      // The watch takes who is on the board; people who left take their pointers and strokes with them (watchChanged).
      this.options.watch.watchers(data, me);
      return;
    }
    if (typeof row.accountId !== 'string' || typeof row.client !== 'string') return;
    // This screen's own frames come back to it: skipped.
    if (row.client === this.options.client && (me === null || row.accountId === me)) return;
    const accountId = row.accountId;
    const screen = `${accountId}:${row.client}`;
    const at = this.now();
    if (event === 'drawing.pointer') {
      if (typeof row.x !== 'number' || typeof row.y !== 'number') return;
      const pointers = new Map(this.state.pointers);
      pointers.set(screen, { accountId, x: row.x, y: row.y, tool: row.tool === 'laser' ? 'laser' : 'pointer', down: row.down === true, at });
      this.set({ pointers });
      return;
    }
    if (event !== 'drawing.live' || !row.stroke || typeof row.stroke !== 'object') return;
    const frame = row.stroke as Partial<StrokeFrame>;
    if (typeof frame.id !== 'string' || !Array.isArray(frame.points)) return;
    const key = `${screen}:${frame.id}`;
    const current = this.state.strokes.find((stroke) => stroke.key === key);
    // Frames follow on from what is here: one that does not (lost, out of order, or a stroke joined midway) is
    // dropped, and the finished element brings the stroke. A stroke stops growing here at the cap.
    const known = current?.element.points.length ?? 0;
    if (frame.from !== known) return;
    const room = Math.max(0, LIVE_STROKE_POINTS_MAX - known);
    const added = frame.points.slice(0, room);
    const points = [...(current?.element.points ?? []), ...added];
    const pressures = Array.isArray(frame.pressures) ? [...(current?.element.pressures ?? []), ...frame.pressures.slice(0, room)] : [];
    const whole = pressures.length === points.length;
    const element: LiveStrokeElement = {
      id: frame.id,
      x: Number(frame.x) || 0,
      y: Number(frame.y) || 0,
      points,
      pressures: whole ? pressures : [],
      simulatePressure: frame.simulatePressure === true || !whole,
      strokeColor: typeof frame.strokeColor === 'string' ? frame.strokeColor : '#1e1e1e',
      strokeWidth: typeof frame.strokeWidth === 'number' ? frame.strokeWidth : 2,
      opacity: typeof frame.opacity === 'number' ? frame.opacity : 100,
    };
    const strokes = this.state.strokes.filter((stroke) => stroke.key !== key);
    strokes.push({ key, accountId, element, done: frame.done === true, at });
    const next: Partial<LiveState> = { strokes };
    const pointer = row.pointer as { x?: unknown; y?: unknown } | undefined;
    if (pointer && typeof pointer.x === 'number' && typeof pointer.y === 'number') {
      const pointers = new Map(this.state.pointers);
      pointers.set(screen, { accountId, x: pointer.x, y: pointer.y, tool: 'pointer', down: frame.done !== true, at });
      next.pointers = pointers;
    }
    this.set(next);
  }

  /** Elements arrived through the sync: the strokes in progress they finish leave the overlay. */
  arrived(elements: readonly { id: string }[]): void {
    if (!this.state.strokes.length) return;
    const ids = new Set(elements.map((element) => element.id));
    const strokes = this.state.strokes.filter((stroke) => !ids.has(stroke.element.id));
    if (strokes.length !== this.state.strokes.length) this.set({ strokes });
  }

  /** Drops strokes whose sender went quiet, finished ones whose element never came, and cursors long still. */
  sweep(): void {
    const now = this.now();
    const strokes = this.state.strokes.filter((stroke) => now - stroke.at < (stroke.done ? STROKE_DONE_MS : STROKE_IDLE_MS));
    const pointers = new Map([...this.state.pointers].filter(([, pointer]) => now - pointer.at < CURSOR_IDLE_MS));
    const next: Partial<LiveState> = {};
    if (strokes.length !== this.state.strokes.length) next.strokes = strokes;
    if (pointers.size !== this.state.pointers.size) next.pointers = pointers;
    if (next.strokes || next.pointers) this.set(next);
  }

  private scheduleSweep(): void {
    this.sweepTimer = this.timers.set(() => {
      this.sweepTimer = null;
      this.sweep();
      if (this.running) this.scheduleSweep();
    }, SWEEP_MS);
  }

  /** Pointers and strokes of people no longer drawing on the board go with them. */
  private keepPresent(people: readonly BoardPerson[]): Partial<LiveState> {
    const here = new Set(people.filter((person) => person.editing).map((person) => person.accountId));
    const pointers = new Map([...this.state.pointers].filter(([, pointer]) => here.has(pointer.accountId)));
    const strokes = this.state.strokes.filter((stroke) => here.has(stroke.accountId));
    return {
      ...(pointers.size !== this.state.pointers.size ? { pointers } : {}),
      ...(strokes.length !== this.state.strokes.length ? { strokes } : {}),
    };
  }
}

/** A person's colour when the server sent none (an older server): the web's neutral grey. */
const NO_COLOUR = '#868e96';

/**
 * The cursors the canvas draws: other people drawing on the board, with their name and the colour the board gave
 * them. This person's own other screens are left out, as the web does (the people list names each person once).
 */
export function liveCursors(pointers: ReadonlyMap<string, LiveCursor>, people: readonly BoardPerson[], me: string | null): CanvasCursor[] {
  const byId = new Map(people.filter((person) => person.editing).map((person) => [person.accountId, person]));
  const cursors: CanvasCursor[] = [];
  for (const [key, pointer] of pointers) {
    if (pointer.accountId === me) continue;
    const person = byId.get(pointer.accountId);
    if (!person) continue;
    cursors.push({ key, x: pointer.x, y: pointer.y, name: person.name, color: person.color ?? NO_COLOUR, down: pointer.down });
  }
  return cursors;
}

/** The strokes the canvas draws, without what only native needs. */
export function liveStrokes(strokes: readonly LiveStroke[]): CanvasStroke[] {
  return strokes.map((stroke) => ({ key: stroke.key, element: stroke.element }));
}
