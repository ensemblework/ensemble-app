import type { IconName } from '@/components/icon';

import type { MorningBrief, TodayHome, TodayTask } from './today';

/**
 * Today, as the screen draws it, from `GET /api/today/home` and `GET /api/brief/today`.
 * Counts follow the web desk: open work, due and overdue on the calendar day in
 * the person's zone (the phone's own zone, as the web desk uses the browser's;
 * the saved account zone only when the phone's is vague, like UTC). A date-only
 * due keeps its date in every zone, as the hub's shared `dueDay` does. Tasks the board hides (`sourceRef` `node:` or `code:`) are
 * left out. The agents chip is open tasks whose owner is `agent` (the home
 * payload has no running-job count). Pinned cards are `todayFocus: "keep"`.
 * No emoji: the app does not render icon emoji, including any the API sends.
 */

export type TodayView = {
  glance: { open: number; dueToday: number; overdue: number; agents: number };
  /** `icon` is a line icon; the API sends none, so real pinned tiles show the title only. */
  pinned: { id: string; title: string; icon?: IconName }[];
  brief: { time?: string; text: string };
  focus: { id: string; title: string; meta: string }[];
};

const OPEN = new Set(['proposed', 'todo', 'in_progress', 'blocked', 'waiting_approval']);
const NOT_WORK = new Set(['time', 'mock', 'decision']);
const PRIORITY_RANK: Record<string, number> = { critical: 0, p0: 1, p1: 2, p2: 3 };

const dayFormatters = new Map<string, Intl.DateTimeFormat>();
const weekdayFormatters = new Map<string, Intl.DateTimeFormat>();
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function formatter(cache: Map<string, Intl.DateTimeFormat>, locale: string, timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const existing = cache.get(timeZone);
  if (existing) return existing;
  const created = new Intl.DateTimeFormat(locale, { timeZone, ...options });
  cache.set(timeZone, created);
  return created;
}

export function timeZoneOrUtc(timeZone: string): string {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone }).format(0);
    return timeZone;
  } catch {
    return 'UTC';
  }
}

/** The phone's own time zone. */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** A zone that says nothing about where the person is (UTC, `Etc/…`), as in the hub's shared helper. */
export function isVagueTimeZone(zone: string | null | undefined): boolean {
  if (!zone) return true;
  return /^(UTC|GMT|UCT|Zulu|Universal|Greenwich)$/i.test(zone) || /^Etc\//i.test(zone);
}

/** The zone Today counts in: the phone's, unless it is vague and the account has a saved one. */
export function todayZone(savedZone: string, device = deviceTimeZone()): string {
  return timeZoneOrUtc(isVagueTimeZone(device) && !isVagueTimeZone(savedZone) ? savedZone : device);
}

/** Calendar day `YYYY-MM-DD` in `timeZone`. */
export function calendarDay(date: Date, timeZone: string): string {
  const parts = formatter(dayFormatters, 'en-CA', timeZone, { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** The hub stores a date-only due at midnight UTC. */
function isDateOnlyDue(date: Date): boolean {
  return date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0 && date.getUTCMilliseconds() === 0;
}

/** The day a task is due: a date-only due keeps its date everywhere; a timed due falls on its date in `timeZone`. */
export function dueDay(due: string | null, timeZone: string): string | null {
  if (!due) return null;
  if (DATE_ONLY.test(due)) return due;
  const date = new Date(due);
  if (Number.isNaN(date.getTime())) return null;
  return isDateOnlyDue(date) ? date.toISOString().slice(0, 10) : calendarDay(date, timeZone);
}

function onBoard(task: TodayTask): boolean {
  return !task.sourceRef.startsWith('node:') && !task.sourceRef.startsWith('code:');
}

/** A proposal put off with Later is not open work until it comes back. */
function isPutOff(task: TodayTask, now: number): boolean {
  if (task.status !== 'proposed' || !task.snoozedUntil) return false;
  const until = Date.parse(task.snoozedUntil);
  return !Number.isNaN(until) && until > now;
}

function isOpen(task: TodayTask, now: number): boolean {
  return onBoard(task) && OPEN.has(task.status) && !isPutOff(task, now);
}

/** `0 8 * * *` and other single-time crons become `08:00`. Anything else has no clock. */
export function briefClock(cron: string): string | undefined {
  const match = /^(\d{1,2}) (\d{1,2}) /.exec(cron.trim());
  if (!match) return undefined;
  const minute = Number(match[1]);
  const hour = Number(match[2]);
  if (!Number.isInteger(minute) || !Number.isInteger(hour) || minute > 59 || hour > 23) return undefined;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function focusMeta(task: TodayTask, today: string, timeZone: string): string {
  const parts: string[] = [];
  const day = dueDay(task.due, timeZone);
  if (day && day < today) parts.push('Overdue');
  else if (day === today) parts.push('Due today');
  else if (day) {
    // Noon UTC on the due day names the right weekday in any zone.
    const weekday = formatter(weekdayFormatters, 'en-GB', 'UTC', { weekday: 'short' }).format(new Date(`${day}T12:00:00.000Z`));
    parts.push(`Due ${weekday}`);
  }
  if (task.priority === 'critical' || task.priority === 'p0') parts.push('High');
  return parts.join(' · ');
}

function focusQueue(tasks: TodayTask[], today: string, timeZone: string): TodayTask[] {
  return tasks
    .map((task, index) => ({ task, index }))
    .filter(({ task }) => (task.status === 'todo' || task.status === 'in_progress') && onBoard(task) && !NOT_WORK.has(task.taskType ?? ''))
    .sort((a, b) => {
      const aDay = dueDay(a.task.due, timeZone);
      const bDay = dueDay(b.task.due, timeZone);
      const bucket = (day: string | null) => (day == null ? 2 : day < today ? 0 : day === today ? 1 : 2);
      return (
        bucket(aDay) - bucket(bDay) ||
        (PRIORITY_RANK[a.task.priority] ?? 2) - (PRIORITY_RANK[b.task.priority] ?? 2) ||
        (aDay ? 0 : 1) - (bDay ? 0 : 1) ||
        (aDay ?? '').localeCompare(bDay ?? '') ||
        (a.task.status === 'in_progress' ? 0 : 1) - (b.task.status === 'in_progress' ? 0 : 1) ||
        a.index - b.index
      );
    })
    .slice(0, 3)
    .map(({ task }) => task);
}

export function todayView(home: TodayHome, brief: MorningBrief | null, now = new Date(), zone?: string): TodayView {
  const timeZone = zone ? timeZoneOrUtc(zone) : todayZone(home.timezone);
  const today = calendarDay(now, timeZone);
  const nowMs = now.getTime();
  const open = home.tasks.filter((task) => isOpen(task, nowMs));
  return {
    glance: {
      open: open.length,
      dueToday: open.filter((task) => dueDay(task.due, timeZone) === today).length,
      overdue: open.filter((task) => {
        const day = dueDay(task.due, timeZone);
        return day != null && day < today;
      }).length,
      agents: open.filter((task) => task.owner === 'agent').length,
    },
    pinned: open.filter((task) => task.todayFocus === 'keep').map((task) => ({ id: task.id, title: task.title })),
    brief: {
      time: brief?.routine ? briefClock(brief.routine.cron) : undefined,
      text: brief?.brief?.trim() ?? '',
    },
    focus: focusQueue(open, today, timeZone).map((task) => ({ id: task.id, title: task.title, meta: focusMeta(task, today, timeZone) })),
  };
}
