import { DrawingChangedSchema, type DrawingChangedNotice } from './drawing';

/**
 * Open boards hear the hub stream's `drawing.changed` notices here (`src/api/live-events.ts` passes them
 * on), and catch up when the stream comes back after a gap. Each open board's `DrawingSync` watches while
 * its screen is open.
 */
type Watcher = {
  notice(notice: DrawingChangedNotice): void;
  resume(): void;
  /** Someone opened or left a whiteboard (`whiteboard.live`, data `{ id }`): who may draw on it may have changed. */
  live?(boardId: string): void;
  /**
   * A frame for the boards open on this screen (`drawing.watchers`, `drawing.pointer`, `drawing.live`): the hub
   * sends them only to screens watching that board, named by the stream's client id.
   */
  frame?(event: BoardFrameEvent, data: unknown): void;
};

export const BOARD_FRAME_EVENTS = ['drawing.watchers', 'drawing.pointer', 'drawing.live'] as const;
export type BoardFrameEvent = (typeof BOARD_FRAME_EVENTS)[number];

export function isBoardFrameEvent(event: string): event is BoardFrameEvent {
  return (BOARD_FRAME_EVENTS as readonly string[]).includes(event);
}

const watchers = new Set<Watcher>();

export function watchDrawings(watcher: Watcher): () => void {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
}

/** A `drawing.changed` event's data, for every open board (each skips other boards and its own writes). */
export function noticeDrawings(data: unknown): void {
  const parsed = DrawingChangedSchema.safeParse(data);
  if (!parsed.success) return;
  for (const watcher of watchers) watcher.notice(parsed.data);
}

/** A `whiteboard.live` event's data, for the open boards. */
export function noticeBoardLive(data: unknown): void {
  const id = typeof data === 'object' && data !== null && typeof (data as { id?: unknown }).id === 'string' ? (data as { id: string }).id : null;
  if (!id) return;
  for (const watcher of watchers) watcher.live?.(id);
}

/** A live frame's data, for the open boards (each skips other boards' frames and its own). */
export function noticeBoardFrame(event: BoardFrameEvent, data: unknown): void {
  for (const watcher of watchers) watcher.frame?.(event, data);
}

/** The stream reconnected: notices may have been missed. */
export function resumeDrawings(): void {
  for (const watcher of watchers) watcher.resume();
}
