import type { Href } from 'expo-router';

import type { AgentKind } from '@/components/avatar';

import { agentKindOf } from './decisions-view';

import type { Routine } from './routines';
import { isLive, type Run } from './runs';

/**
 * What the Runs list shows (design/06-more/02-runs.png), from `GET /api/runs`
 * plus each routine's latest run (routine runs are not in `/api/runs`).
 * Pure, so it is tested without a server.
 */

export type RunFilter = 'all' | 'agents' | 'routines' | 'cloud';
export type RunState = 'running' | 'done' | 'failed' | 'stopped' | 'waiting';

export type RunRow = {
  key: string;
  kind: 'agent' | 'cloud' | 'routine';
  /** Whose logo the row shows: the agent that ran it (Ensemble's own agent when unnamed), or `routine`. */
  agent: AgentKind;
  title: string;
  state: RunState;
  /** "Codex · 1m 19s · HomeServer". */
  subtitle: string;
  /** When it started (ISO): the time on the right and the day group. */
  at: string;
  href: Href;
};

export type RunGroup = { title: string; rows: RunRow[] };

export function runState(run: Pick<Run, 'outcome' | 'jobStatus' | 'endedAt'>): RunState {
  if (isLive(run)) return 'running';
  switch (run.outcome) {
    case 'success':
      return 'done';
    case 'cancelled':
      return 'stopped';
    case 'waiting_approval':
    case 'needs_info':
      return 'waiting';
    case 'failed':
      return 'failed';
    default:
      break;
  }
  switch (run.jobStatus) {
    case 'succeeded':
      return 'done';
    case 'cancelled':
    case 'interrupted':
      return 'stopped';
    case 'waiting_approval':
    case 'blocked':
      return 'waiting';
    case 'failed':
      return 'failed';
    default:
      return run.endedAt ? 'done' : 'running';
  }
}

/** "18s", "1m 19s" (under two minutes), "12m", "1h 5m". */
export function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 120) return `1m ${seconds - 60}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

const STATE_WORD: Partial<Record<RunState, string>> = { stopped: 'stopped', failed: 'failed', waiting: 'waiting on you' };

export function runRow(run: Run, now: Date = new Date()): RunRow {
  const state = runState(run);
  const cloud = run.where === 'server';
  const end = run.endedAt ? new Date(run.endedAt) : state === 'running' ? now : null;
  const duration = end ? formatDuration(end.getTime() - new Date(run.startedAt).getTime()) : null;
  const engine = run.engineName ?? 'Ensemble agent';
  const parts = [cloud ? `${engine} cloud` : engine, STATE_WORD[state] ?? duration, cloud ? null : run.deviceName].filter(Boolean);
  return {
    key: `run-${run.id}`,
    kind: cloud ? 'cloud' : 'agent',
    agent: agentKindOf(run.engineName) ?? 'ensemble',
    title: run.title,
    state,
    subtitle: parts.join(' · '),
    at: run.startedAt,
    href: { pathname: '/more/runs/[runId]', params: { runId: run.id } },
  };
}

/** A routine's latest run, as one row. Routines that never ran have none. */
export function routineRow(routine: Routine): RunRow | null {
  if (!routine.lastRunAt) return null;
  const state: RunState = routine.lastStatus === 'running' ? 'running' : routine.lastStatus === 'failed' ? 'failed' : 'done';
  return {
    key: `routine-${routine.id}`,
    kind: 'routine',
    agent: 'routine',
    title: routine.title,
    state,
    subtitle: ['Routine', STATE_WORD[state]].filter(Boolean).join(' · '),
    at: routine.lastRunAt,
    href: { pathname: '/more/routines/[routineId]', params: { routineId: routine.id } },
  };
}

export function matchesFilter(row: RunRow, filter: RunFilter, query: string): boolean {
  if (filter === 'agents' && row.kind !== 'agent') return false;
  if (filter === 'routines' && row.kind !== 'routine') return false;
  if (filter === 'cloud' && row.kind !== 'cloud') return false;
  const q = query.trim().toLowerCase();
  return !q || row.title.toLowerCase().includes(q) || row.subtitle.toLowerCase().includes(q);
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/** "Today", "Yesterday", then "Mon 30 Nov". */
export function dayTitle(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (dayKey(date) === dayKey(now)) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(date) === dayKey(yesterday)) return 'Yesterday';
  return date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Newest first, grouped by day. */
export function groupByDay(rows: RunRow[], now: Date = new Date()): RunGroup[] {
  const sorted = [...rows].sort((a, b) => b.at.localeCompare(a.at));
  const groups: RunGroup[] = [];
  for (const row of sorted) {
    const title = dayTitle(row.at, now);
    const last = groups.at(-1);
    if (last && last.title === title) last.rows.push(row);
    else groups.push({ title, rows: [row] });
  }
  return groups;
}

/** "21:12" (24-hour, as in the mockups). */
export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/** More's Runs row subtitle: "3 today · 1 stopped". */
export function runsSummary(rows: RunRow[], now: Date = new Date()): string {
  const today = rows.filter((row) => dayTitle(row.at, now) === 'Today');
  if (today.length === 0) return 'None today';
  const running = today.filter((row) => row.state === 'running').length;
  const stopped = today.filter((row) => row.state === 'stopped' || row.state === 'failed').length;
  return [`${today.length} today`, running ? `${running} running` : null, stopped ? `${stopped} stopped` : null].filter(Boolean).join(' · ');
}
