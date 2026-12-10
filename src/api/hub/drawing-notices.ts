import { DrawingChangedSchema, type DrawingChangedNotice } from './drawing';

/**
 * Open boards hear the hub stream's `drawing.changed` notices here (`src/api/live-events.ts` passes them
 * on), and catch up when the stream comes back after a gap. Each open board's `DrawingSync` watches while
 * its screen is open.
 */
type Watcher = { notice(notice: DrawingChangedNotice): void; resume(): void };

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

/** The stream reconnected: notices may have been missed. */
export function resumeDrawings(): void {
  for (const watcher of watchers) watcher.resume();
}
