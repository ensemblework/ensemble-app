/**
 * The schedules a routine made on the phone can have, as cron in the
 * person's time zone (the server takes the zone from their settings). Other
 * kinds (a change in Ensemble, a webhook, any cron) are made on the web; the
 * phone lists and runs them all. Pure, tested in `profiles.test.ts`.
 */

export type Repeat = 'daily' | 'weekdays' | 'weekly' | 'hourly';

export const REPEATS: readonly { id: Repeat; label: string }[] = [
  { id: 'daily', label: 'Every day' },
  { id: 'weekdays', label: 'Weekdays' },
  { id: 'weekly', label: 'Every Monday' },
  { id: 'hourly', label: 'Every hour' },
];

/** The hours a routine can start at, on the hour. */
export const HOURS: readonly number[] = Array.from({ length: 24 }, (_, hour) => hour);

/** "09:00". */
export function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

/** The cron line the server keeps: minute, hour, day of month, month, day of week. */
export function scheduleCron(repeat: Repeat, hour: number): string {
  if (repeat === 'hourly') return '0 * * * *';
  const at = Math.min(23, Math.max(0, Math.round(hour)));
  if (repeat === 'weekdays') return `0 ${at} * * 1-5`;
  if (repeat === 'weekly') return `0 ${at} * * 1`;
  return `0 ${at} * * *`;
}

/** "Every day at 09:00", "Every hour": what the form says it will do. */
export function scheduleLabel(repeat: Repeat, hour: number): string {
  if (repeat === 'hourly') return 'Every hour';
  const label = REPEATS.find((row) => row.id === repeat)!.label;
  return `${label} at ${hourLabel(hour)}`;
}

/** "in 3 hours", "in 2 days", "in a minute": how long until a routine's next run. */
export function untilLabel(iso: string | null | undefined, now: number = Date.now()): string | null {
  if (!iso) return null;
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return null;
  const minutes = Math.round((at - now) / 60_000);
  if (minutes <= 1) return 'in a minute';
  if (minutes < 60) return `in ${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? 'in an hour' : `in ${hours} hours`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'tomorrow' : `in ${days} days`;
}

/** This device's time zone ("Europe/London"), sent with a new routine as the web sends the browser's; UTC when unknown. */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
