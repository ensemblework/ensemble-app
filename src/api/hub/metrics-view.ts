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

/** "5-hour", "Weekly", "Monthly", or the server's label without " limit". */
export function windowLabel(window: Pick<UsageWindow, 'kind' | 'label'>): string {
  switch (window.kind) {
    case 'session':
      return /5.?h/i.test(window.label) ? '5-hour' : window.label.replace(/ limit$/i, '');
    case 'daily':
      return 'Daily';
    case 'weekly':
      return 'Weekly';
    case 'monthly':
      return 'Monthly';
    default:
      return window.label.replace(/ limit$/i, '');
  }
}

/** "resets 1h 05m" within a day, "resets Sun" within a week, then "resets 1 Jan". */
export function resetLabel(resetsAt: string | undefined, now: Date = new Date()): string {
  if (!resetsAt) return '';
  const at = new Date(resetsAt);
  const ms = at.getTime() - now.getTime();
  if (Number.isNaN(ms)) return '';
  if (ms <= 60_000) return 'resets now';
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `resets ${minutes}m`;
  if (minutes < 24 * 60) return `resets ${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
  if (ms < 7 * 24 * 3_600_000) return `resets ${at.toLocaleDateString('en-GB', { weekday: 'short' })}`;
  return `resets ${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}

/** Plans with two or more windows get their own card; the rest share one card of short rows. */
export function splitPlans(plans: PlanUsage[]): { cards: PlanUsage[]; rows: PlanUsage[] } {
  return { cards: plans.filter((plan) => plan.windows.length >= 2), rows: plans.filter((plan) => plan.windows.length < 2) };
}

/** The agent's monogram, as drawn in the mockups. */
export function agentMonogram(agent: string, label: string): string {
  const known: Record<string, string> = { claude: 'CC', 'claude-code': 'CC', codex: 'Cx', cursor: 'Cu', copilot: 'Co', gemini: 'Ge' };
  return known[agent.toLowerCase()] ?? (label.replace(/[^A-Za-z0-9]/g, '').slice(0, 2) || '?');
}

/** "ChatGPT Pro plan"; null when the plan is unknown. */
export function planLine(plan: string | null): string | null {
  if (!plan) return null;
  return /plan$/i.test(plan.trim()) ? plan.trim() : `${plan.trim()} plan`;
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
