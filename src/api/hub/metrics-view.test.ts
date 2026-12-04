import { barFill, chartSummary, clampPercent, creditBars, planLine, resetLabel, splitPlans, usageTone, windowLabel, agentMonogram } from './metrics-view';
import type { PlanUsage } from './metrics';

describe('usage bar maths', () => {
  it('clamps to whole percents between 0 and 100', () => {
    expect(clampPercent(86.4)).toBe(86);
    expect(clampPercent(-3)).toBe(0);
    expect(clampPercent(140)).toBe(100);
    expect(clampPercent(Number.NaN)).toBe(0);
  });

  it('is green with room, amber from 80 %, red at the limit', () => {
    expect(usageTone(41)).toBe('green');
    expect(usageTone(79.4)).toBe('green');
    expect(usageTone(80)).toBe('amber');
    expect(usageTone(99)).toBe('amber');
    expect(usageTone(100)).toBe('red');
    expect(usageTone(120)).toBe('red');
  });

  it('keeps any use visible as a sliver, and nothing at zero', () => {
    expect(barFill(0)).toBe(0);
    expect(barFill(1)).toBe(2);
    expect(barFill(2)).toBe(2);
    expect(barFill(62)).toBe(62);
  });
});

describe('labels', () => {
  it('names the windows as the mockup does', () => {
    expect(windowLabel({ kind: 'session', label: '5-hour limit' })).toBe('5-hour');
    expect(windowLabel({ kind: 'weekly', label: 'Weekly limit (all models)' })).toBe('Weekly');
    expect(windowLabel({ kind: 'monthly', label: 'Premium requests' })).toBe('Monthly');
    expect(windowLabel({ kind: 'other', label: 'Opus limit' })).toBe('Opus');
  });

  it('says when a window resets: hours and minutes, a weekday, then a date', () => {
    const now = new Date('2026-12-04T10:00:00');
    expect(resetLabel(undefined, now)).toBe('');
    expect(resetLabel('2026-12-04T10:00:30', now)).toBe('resets now');
    expect(resetLabel('2026-12-04T10:45:00', now)).toBe('resets 45m');
    expect(resetLabel('2026-12-04T11:05:00', now)).toBe('resets 1h 05m');
    expect(resetLabel('2026-12-06T00:00:00', now)).toBe('resets Sun');
    expect(resetLabel('2027-01-01T00:00:00', now)).toBe('resets 1 Jan');
  });

  it('adds "plan" once', () => {
    expect(planLine('ChatGPT Pro')).toBe('ChatGPT Pro plan');
    expect(planLine('Max plan')).toBe('Max plan');
    expect(planLine(null)).toBeNull();
  });

  it('draws the known agent monograms and falls back to the label', () => {
    expect(agentMonogram('codex', 'Codex')).toBe('Cx');
    expect(agentMonogram('claude', 'Claude Code')).toBe('CC');
    expect(agentMonogram('gemini', 'Gemini CLI')).toBe('Ge');
    expect(agentMonogram('amp', 'Amp')).toBe('Am');
  });
});

describe('splitPlans', () => {
  const plan = (agent: string, windows: number): PlanUsage => ({
    agent,
    label: agent,
    plan: null,
    windows: Array.from({ length: windows }, (_, i) => ({ id: `${agent}-${i}`, label: 'x', usedPercent: 10, kind: 'other' })),
  });

  it('gives plans with two windows a card and puts the rest in rows', () => {
    const { cards, rows } = splitPlans([plan('codex', 2), plan('cursor', 1), plan('gemini', 0)]);
    expect(cards.map((p) => p.agent)).toEqual(['codex']);
    expect(rows.map((p) => p.agent)).toEqual(['cursor', 'gemini']);
  });
});

describe('creditBars', () => {
  const now = new Date('2026-12-04T10:00:00');
  const days = [
    { day: '2026-12-02', credits: 40 },
    { day: '2026-12-03', credits: null },
    { day: '2026-12-04', credits: 80 },
  ];

  it('scales to the busiest day and marks today', () => {
    const bars = creditBars(days, now);
    expect(bars.map((b) => b.height)).toEqual([0.5, 0, 1]);
    expect(bars.map((b) => b.today)).toEqual([false, false, true]);
    expect(bars.map((b) => b.letter)).toEqual(['W', 'T', 'F']);
  });

  it('has no height when nothing was used', () => {
    expect(creditBars([{ day: '2026-12-04', credits: 0 }], now)[0].height).toBe(0);
  });

  it('reads the chart out in words', () => {
    expect(chartSummary(creditBars(days, now))).toBe('Credits per day, last 3 days: 120 in all. Today 80. Busiest Friday, 80.');
    expect(chartSummary([])).toBe('No credits used.');
  });
});
