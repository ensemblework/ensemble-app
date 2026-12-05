import { isoDate } from './page-suggestions';

/**
 * Due dates on a task's page. The server keeps a whole-day due date as midnight UTC of that day
 * (`dateOnlyDue`), the same day in every time zone (`dueDay` in shared-types); any other time is a
 * moment, shown on the phone's own day. Pure, for `page-due.test.ts`.
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** The day a due date falls on, `YYYY-MM-DD`, or null. */
export function dueDay(due: string | null | undefined): string | null {
  if (!due) return null;
  if (DATE_ONLY.test(due)) return due;
  const date = new Date(due);
  if (Number.isNaN(date.getTime())) return null;
  const midnightUtc = date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0 && date.getUTCMilliseconds() === 0;
  return midnightUtc ? date.toISOString().slice(0, 10) : isoDate(date);
}

/** "Fri, 11 Dec", with the year when it is not this year. */
export function dueDayLabel(day: string, now = new Date()): string {
  const date = new Date(`${day}T12:00:00`);
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'short' });
  const rest = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
  return `${weekday}, ${rest}`;
}

/** The quick picks of the Due menu: today, tomorrow, next Monday, a week from today. */
export function dueChoices(now = new Date()): { key: string; label: string; day: string }[] {
  const add = (days: number) => {
    const date = new Date(now);
    date.setDate(date.getDate() + days);
    return isoDate(date);
  };
  return [
    { key: 'today', label: 'Today', day: add(0) },
    { key: 'tomorrow', label: 'Tomorrow', day: add(1) },
    { key: 'monday', label: 'Next Monday', day: add((8 - now.getDay()) % 7 || 7) },
    { key: 'week', label: 'In a week', day: add(7) },
  ];
}

/** Past due: before today, on the phone's calendar. */
export function isOverdue(day: string, now = new Date()): boolean {
  return day < isoDate(now);
}
