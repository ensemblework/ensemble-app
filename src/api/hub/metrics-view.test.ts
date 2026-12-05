import { barFill, chartSummary, clampPercent, countText, creditBars, percentText, planLine, planNote, resetText, sharedReset, usageTone, windowName } from './metrics-view';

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
  it('names each window as the server does, less "limit", so two windows never share a name', () => {
    expect(windowName({ kind: 'session', label: '5-hour limit' })).toBe('5-hour');
    expect(windowName({ kind: 'weekly', label: 'Weekly Opus limit' })).toBe('Weekly Opus');
    expect(windowName({ kind: 'monthly', label: 'Monthly limit' })).toBe('Monthly');
    expect(windowName({ kind: 'monthly', label: 'Monthly · Cursor models' })).toBe('Monthly · Cursor models');
    expect(windowName({ kind: 'monthly', label: 'Monthly premium requests' })).toBe('Monthly premium requests');
    expect(windowName({ kind: 'weekly', label: '' })).toBe('Weekly');
  });

  it('writes a sliver as <1%', () => {
    expect(percentText(0)).toBe('0%');
    expect(percentText(0.4)).toBe('<1%');
    expect(percentText(41.6)).toBe('42%');
  });

  it('says when a window resets: hours and minutes, a weekday and time, then a date', () => {
    const now = new Date('2026-12-04T10:00:00');
    expect(resetText(undefined, now)).toBe('');
    expect(resetText('2026-12-04T10:00:30', now)).toBe('Resets now');
    expect(resetText('2026-12-04T10:45:00', now)).toBe('Resets in 45m');
    expect(resetText('2026-12-04T11:05:00', now)).toBe('Resets in 1h 5m');
    expect(resetText('2026-12-04T13:00:00', now)).toBe('Resets in 3h');
    expect(resetText('2026-12-06T16:30:00', now)).toBe('Resets Sun 16:30');
    expect(resetText('2027-01-01T00:00:00', now)).toBe('Resets 1 Jan');
  });

  it('shows a reset once when every window shares it', () => {
    expect(sharedReset([{ resetsAt: 'a' }, { resetsAt: 'a' }])).toBe('a');
    expect(sharedReset([{ resetsAt: 'a' }, { resetsAt: 'b' }])).toBeNull();
    expect(sharedReset([{ resetsAt: 'a' }])).toBeNull();
  });

  it('writes the counts a vendor reports', () => {
    expect(countText({ used: 156, limit: 300, unit: 'premium requests' })).toBe('156 of 300 premium requests');
    expect(countText({ used: 538_000, limit: 1_000_000, unit: 'AI credits' })).toBe('538K of 1M AI credits');
    expect(countText({ used: 12 })).toBe('12 used');
    expect(countText({})).toBeNull();
  });

  it('names the plan once, as the web does', () => {
    expect(planLine('ChatGPT Pro')).toBe('ChatGPT Pro plan');
    expect(planLine('Max plan')).toBe('Max plan');
    expect(planLine('pro_plus')).toBe('Pro plus plan');
    expect(planLine('api_key')).toBe('API key');
    expect(planLine(null)).toBeNull();
  });

  it('says a sign-in has no plan limits, else why nothing is reported', () => {
    expect(planNote({ windows: [], note: 'Claude reports no plan limits for this sign-in (an API key or a cloud provider has none).' })).toBe('No plan limits for this sign-in.');
    expect(planNote({ windows: [], note: 'Plan usage not reported' })).toBe('Plan usage not reported');
    expect(planNote({ windows: [], note: null })).toBe('No usage reported yet.');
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
