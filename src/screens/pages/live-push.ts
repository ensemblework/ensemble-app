import { useEffect, useState } from 'react';

import { liveCursors, liveStrokes, type BoardLive } from '@/api/hub/whiteboard-live';
import type { BoardWatch } from '@/api/hub/whiteboard-watch';
import type { CanvasCursor, CanvasStroke, LiveUpdate } from '@/dom/whiteboard/live-ink';

/** Other people's strokes and cursors go over to the canvas at most this often. */
export const LIVE_PUSH_MS = 40;

/**
 * What the canvas has of other people's strokes, so a push carries only what changed: each crosses the bridge as
 * JSON, and a long stroke sent whole on every frame would grow with the square of its length. `reset` when the
 * canvas starts empty (a new web view, Try again, iOS reloading it).
 */
export class LivePush {
  private sent = new Map<string, number>();
  private cursors = '';

  reset(): void {
    this.sent.clear();
    this.cursors = '';
  }

  /** The update that brings the canvas to these strokes and cursors, or null when it has them. */
  diff(strokes: readonly CanvasStroke[], cursors: readonly CanvasCursor[]): LiveUpdate | null {
    const parts: LiveUpdate['strokes'] = [];
    const here = new Set<string>();
    for (const { key, element } of strokes) {
      here.add(key);
      const had = this.sent.get(key);
      const count = element.points.length;
      if (had === count) continue;
      const from = had !== undefined && had < count ? had : 0;
      parts.push({
        key,
        from,
        element: from ? { ...element, points: element.points.slice(from), pressures: element.pressures.length === count ? element.pressures.slice(from) : [] } : element,
      });
      this.sent.set(key, count);
    }
    const gone = [...this.sent.keys()].filter((key) => !here.has(key));
    for (const key of gone) this.sent.delete(key);
    const text = JSON.stringify(cursors);
    const moved = text !== this.cursors;
    this.cursors = text;
    if (!parts.length && !gone.length && !moved) return null;
    return { strokes: parts, gone, cursors: moved ? [...cursors] : null };
  }
}

/**
 * Pushes other people's strokes and cursors to the canvas while it is ready (`ready`): never before, since the
 * web view's handle does not exist until then and calling it would throw. `epoch` goes up when the canvas lost what
 * it had (its web view was reloaded): everything is sent again. Returns nothing; `send` gets each update.
 */
export function useLivePush(options: {
  ready: boolean;
  epoch: number;
  live: Pick<BoardLive, 'getState' | 'subscribe'>;
  watch: Pick<BoardWatch, 'getState' | 'subscribe'>;
  me: string | null;
  send: (update: LiveUpdate) => boolean;
}): void {
  const { ready, epoch, live, watch, me, send } = options;
  const [push] = useState(() => new LivePush());
  useEffect(() => {
    if (!ready) return;
    // The canvas starts with nothing: what is on the board now goes over whole, at once.
    push.reset();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const run = () => {
      timer = null;
      const state = live.getState();
      const update = push.diff(liveStrokes(state.strokes), liveCursors(state.pointers, watch.getState().people, me));
      // Not taken (the handle went away): everything goes again next time.
      if (update && !send(update)) push.reset();
    };
    const schedule = () => {
      timer ??= setTimeout(run, LIVE_PUSH_MS);
    };
    const offLive = live.subscribe(schedule);
    const offWatch = watch.subscribe(schedule);
    schedule();
    return () => {
      offLive();
      offWatch();
      if (timer) clearTimeout(timer);
    };
  }, [ready, epoch, live, watch, me, send, push]);
}
