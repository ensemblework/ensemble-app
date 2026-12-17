import { dayTitle, type RunRow } from '@/api/hub/runs-view';
import type { Routine } from '@/api/hub/routines';

/**
 * What More's glance tiles and its Runs row tag show, from the loaded runs
 * and routines. Pure, so it is tested without a server.
 */
export type MoreGlance = {
  /** Runs (and routine runs) that started today. */
  today: number;
  /** Running now, on any day. */
  running: number;
  /** Today's runs that stopped or failed. */
  stopped: number;
  /** Runs waiting on the person (an ask, a question). */
  waiting: number;
  /** Routines switched on. */
  routinesOn: number;
};

export function moreGlance(rows: RunRow[], routines: Pick<Routine, 'status'>[], now: Date = new Date()): MoreGlance {
  const today = rows.filter((row) => dayTitle(row.at, now) === 'Today');
  return {
    today: today.length,
    running: rows.filter((row) => row.state === 'running').length,
    stopped: today.filter((row) => row.state === 'stopped' || row.state === 'failed').length,
    waiting: rows.filter((row) => row.state === 'waiting').length,
    routinesOn: routines.filter((routine) => routine.status === 'active').length,
  };
}

export type RowTag = { label: string; tone: 'blue' | 'red' | 'amber' };

/**
 * The small tag at the end of the Runs row: what needs a look first. Waiting on
 * you (amber, "Needs you" only), then stopped today (red), then running (blue).
 */
export function runsTag(glance: MoreGlance): RowTag | null {
  if (glance.waiting > 0) return { label: `${glance.waiting} waiting`, tone: 'amber' };
  if (glance.stopped > 0) return { label: `${glance.stopped} stopped`, tone: 'red' };
  if (glance.running > 0) return { label: `${glance.running} running`, tone: 'blue' };
  return null;
}

/** What a folded day still says: "2 running · 1 failed", or how many finished. */
export function daySummary(rows: RunRow[]): string {
  const count = (state: RunRow['state']) => rows.filter((row) => row.state === state).length;
  const parts = [
    count('waiting') ? `${count('waiting')} waiting on you` : null,
    count('running') ? `${count('running')} running` : null,
    count('failed') ? `${count('failed')} failed` : null,
    count('stopped') ? `${count('stopped')} stopped` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : `${rows.length} finished`;
}
