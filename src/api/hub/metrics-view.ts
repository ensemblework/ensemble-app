import type { MetricsDay, PlanUsage, UsageWindow } from './metrics';

/**
 * Usage-bar maths and labels for Metrics (design/06-more/05-metrics.png).
 * Pure, so it is tested without a server.
 */

export type UsageTone = 'green' | 'amber' | 'red';

/** 0 to 100, whole numbers. */
export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(100, Math.max(0, value)));
}

/** Green while there is room, amber from 80 %, red when the limit is reached. */
export function usageTone(percent: number): UsageTone {
  const p = clampPercent(percent);
  if (p >= 100) return 'red';
  if (p >= 80) return 'amber';
  return 'green';
}

/** The filled part of the bar, in percent. Any use at all stays visible as a sliver. */
export function barFill(percent: number): number {
  const p = clampPercent(percent);
  return p > 0 && p < 2 ? 2 : p;
}

/**
 * A window's name as the server words it, as the web's Metrics shows it, less
 * a trailing "limit": "5-hour", "Weekly Opus", "Monthly · Cursor models",
 * "Monthly premium requests". Two windows of one plan never share a name.
 */
export function windowName(window: Pick<UsageWindow, 'kind' | 'label'>): string {
  const label = window.label.replace(/\s+limit$/i, '').trim();
  if (label) return label;
  return KIND_NAME[window.kind] ?? 'Limit';
}

const KIND_NAME: Record<string, string> = { session: 'Session', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };

/** "42%", "<1%" for a sliver, "0%" (the web's `percentText`). */
export function percentText(percent: number): string {
  if (percent > 0 && percent < 1) return '<1%';
  return `${clampPercent(percent)}%`;
}

/**
 * When a window starts over: "Resets in 2h 48m" within a day, "Resets Fri
 * 16:30" within a week, then "Resets 1 Jan". Empty when the server does not say.
 */
export function resetText(resetsAt: string | null | undefined, now: Date = new Date()): string {
  if (!resetsAt) return '';
  const at = new Date(resetsAt);
  const ms = at.getTime() - now.getTime();
  if (Number.isNaN(ms)) return '';
  if (ms <= 60_000) return 'Resets now';
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `Resets in ${minutes}m`;
  if (minutes < 24 * 60) {
    const rest = minutes % 60;
    return `Resets in ${Math.floor(minutes / 60)}h${rest ? ` ${rest}m` : ''}`;
  }
  if (ms < 6 * 24 * 3_600_000) {
    const day = at.toLocaleDateString('en-GB', { weekday: 'short' });
    const time = at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return `Resets ${day} ${time}`;
  }
  return `Resets ${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}

/** The reset every window of a plan shares (a billing cycle), shown once under them; null otherwise. */
export function sharedReset(windows: readonly Pick<UsageWindow, 'resetsAt'>[]): string | null {
  if (windows.length < 2) return null;
  const first = windows[0].resetsAt;
  return first && windows.every((window) => window.resetsAt === first) ? first : null;
}

function compact(value: number): string {
  if (value >= 1_000_000) return `${Math.round(value / 100_000) / 10}M`;
  if (value >= 1_000) return `${Math.round(value / 100) / 10}K`;
  return String(Math.round(value * 10) / 10);
}

/** "156 of 300 premium requests", "538K used": the counts a vendor reports with the window. */
export function countText(window: { used?: number | null; limit?: number | null; unit?: string | null }): string | null {
  if (typeof window.used !== 'number') return null;
  const unit = window.unit ? ` ${window.unit}` : '';
  return typeof window.limit === 'number' ? `${compact(window.used)} of ${compact(window.limit)}${unit}` : `${compact(window.used)}${unit} used`;
}

/** "Max", "Pro plus", "API key" from what the agent reports ("max", "pro_plus"), as the web's `planName`. */
export function planName(plan: string): string {
  const words = plan.replace(/[_-]+/g, ' ').trim();
  if (/^api ?key$/i.test(words)) return 'API key';
  return words ? words[0].toUpperCase() + words.slice(1) : plan;
}

/** "ChatGPT Pro plan", "Max plan", "API key"; null when the plan is unknown. */
export function planLine(plan: string | null | undefined): string | null {
  if (!plan?.trim()) return null;
  const name = planName(plan.trim());
  return /plan$/i.test(name) || name === 'API key' ? name : `${name} plan`;
}

// Usage notes are free text. These readings from the server (subscriptions/detect.ts) mean the sign-in has no plan limits.
const NO_LIMIT_NOTES = new Set([
  'Codex runs on an API key or its own model provider here: no plan limits.',
  'Claude reports no plan limits for this sign-in (an API key or a cloud provider has none).',
]);

/** What a plan with no windows says instead: no limits for this sign-in, or why nothing is reported. */
export function planNote(plan: Pick<PlanUsage, 'note' | 'windows'>): string {
  if (NO_LIMIT_NOTES.has(plan.note ?? '')) return 'No plan limits for this sign-in.';
  return plan.note?.trim() || 'No usage reported yet.';
}

export type CreditBar = { day: string; letter: string; credits: number; height: number; today: boolean };

/** One bar per day, oldest first; heights are 0 to 1 of the busiest day. */
export function creditBars(days: MetricsDay[], now: Date = new Date()): CreditBar[] {
  const todayKey = localDayKey(now);
  const max = Math.max(0, ...days.map((d) => d.credits ?? 0));
  return days.map((d) => {
    const credits = d.credits ?? 0;
    const date = new Date(`${d.day}T12:00:00`);
    return {
      day: d.day,
      letter: date.toLocaleDateString('en-GB', { weekday: 'narrow' }),
      credits,
      height: max > 0 ? credits / max : 0,
      today: d.day === todayKey,
    };
  });
}

/** What a screen reader hears for the chart. */
export function chartSummary(bars: CreditBar[]): string {
  if (bars.length === 0) return 'No credits used.';
  const total = bars.reduce((sum, bar) => sum + bar.credits, 0);
  const busiest = bars.reduce((top, bar) => (bar.credits > top.credits ? bar : top), bars[0]);
  const today = bars.find((bar) => bar.today);
  const name = (bar: CreditBar) => new Date(`${bar.day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' });
  return [
    `Credits per day, last ${bars.length} days: ${formatCredits(total)} in all.`,
    today ? `Today ${formatCredits(today.credits)}.` : null,
    busiest.credits > 0 ? `Busiest ${name(busiest)}, ${formatCredits(busiest.credits)}.` : null,
  ]
    .filter(Boolean)
    .join(' ');
}

export function formatCredits(value: number): string {
  return value >= 100 ? String(Math.round(value)) : String(Math.round(value * 10) / 10);
}

function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
