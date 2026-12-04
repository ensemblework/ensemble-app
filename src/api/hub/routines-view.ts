import type { Routine } from './routines';

/**
 * Labels for Routines (design/06-more/03-routines.png, 04-routine-detail.png).
 * Pure, so they are tested without a server.
 */

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to) - startOfDay(from)) / 86_400_000);
}

function clock(date: Date): string {
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/** When it last ran: "Today 08:00", "Yesterday", "Fri", "28 Nov". */
export function ranAtLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const days = daysBetween(date, now);
  if (days <= 0) return `Today ${clock(date)}`;
  if (days === 1) return 'Yesterday';
  if (days < 7) return date.toLocaleDateString('en-GB', { weekday: 'short' });
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** The line under a routine card's divider: a muted when, then what it did. */
export function lastRunLine(routine: Routine, now: Date = new Date()): { prefix: string; text: string } {
  if (routine.status === 'paused') return { prefix: 'Paused', text: routine.lastSummary ?? '' };
  if (routine.lastStatus === 'running') return { prefix: 'Now', text: 'Running' };
  if (!routine.lastRunAt) return { prefix: 'Not run yet', text: '' };
  const text = routine.lastStatus === 'failed' ? 'Failed. Open it to see why.' : (routine.lastSummary ?? 'Done');
  return { prefix: ranAtLabel(routine.lastRunAt, now), text };
}

/** "Next run tomorrow at 08:00"; "Paused" when it will not run. */
export function nextRunLine(routine: Pick<Routine, 'status' | 'nextRunAt'>, now: Date = new Date()): string {
  if (routine.status === 'paused' || !routine.nextRunAt) return 'Paused. It will not run until you turn it on.';
  const date = new Date(routine.nextRunAt);
  const days = daysBetween(now, date);
  const time = clock(date);
  if (days <= 0) return `Next run today at ${time}`;
  if (days === 1) return `Next run tomorrow at ${time}`;
  if (days < 7) return `Next run ${date.toLocaleDateString('en-GB', { weekday: 'long' })} at ${time}`;
  return `Next run ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} at ${time}`;
}
