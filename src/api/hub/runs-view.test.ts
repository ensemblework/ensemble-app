import { isoWeek } from './recap';
import type { Routine } from './routines';
import { lastRunLine, nextRunLine, ranAtLabel } from './routines-view';
import type { Run } from './runs';
import { clockTime, dayTitle, formatDuration, groupByDay, matchesFilter, routineRow, runRow, runsSummary, runState } from './runs-view';
import { formatPairingCode, timeLeft } from './pairing';
import { connectionsLabel, mergeSettings, quietHoursLabel, type Settings } from './settings';

const now = new Date('2026-12-04T21:13:19');

function run(extra: Partial<Run>): Run {
  return { id: 'r', title: 'Summarise repo', outcome: null, engineName: 'Codex', where: 'device', deviceName: 'HomeServer', jobId: 'j', jobStatus: null, startedAt: '2026-12-04T21:12:00', endedAt: null, ...extra };
}

function routine(extra: Partial<Routine>): Routine {
  return { id: 'rt', title: 'Morning brief', instruction: 'x', when: 'Daily · 08:00', timezone: 'Asia/Kolkata', status: 'active', nextRunAt: null, lastRunAt: null, lastStatus: null, lastSummary: null, conversationId: null, ...extra };
}

describe('runs', () => {
  it('reads the state from the outcome, then the job', () => {
    expect(runState(run({ jobStatus: 'running' }))).toBe('running');
    expect(runState(run({ outcome: 'success', endedAt: 'x' }))).toBe('done');
    expect(runState(run({ outcome: 'cancelled', endedAt: 'x' }))).toBe('stopped');
    expect(runState(run({ outcome: 'failed', endedAt: 'x' }))).toBe('failed');
    expect(runState(run({ outcome: 'waiting_approval' }))).toBe('waiting');
    expect(runState(run({ jobStatus: 'interrupted', endedAt: 'x' }))).toBe('stopped');
    expect(runState(run({ endedAt: 'x' }))).toBe('done');
  });

  it('formats durations like the mockup', () => {
    expect(formatDuration(18_000)).toBe('18s');
    expect(formatDuration(79_000)).toBe('1m 19s');
    expect(formatDuration(12 * 60_000)).toBe('12m');
    expect(formatDuration(65 * 60_000)).toBe('1h 5m');
    expect(formatDuration(120 * 60_000)).toBe('2h');
    expect(formatDuration(-5)).toBe('0s');
  });

  it('builds a row: agent, time so far, computer', () => {
    expect(runRow(run({ jobStatus: 'running' }), now).subtitle).toBe('Codex · 1m 19s · HomeServer');
    expect(runRow(run({ outcome: 'cancelled', engineName: 'Claude Code', endedAt: '2026-12-04T21:12:30' }), now).subtitle).toBe('Claude Code · stopped · HomeServer');
    const cloud = runRow(run({ where: 'server', outcome: 'success', startedAt: '2026-12-03T22:31:00', endedAt: '2026-12-03T22:37:00' }), now);
    expect(cloud.kind).toBe('cloud');
    expect(cloud.subtitle).toBe('Codex cloud · 6m');
    expect(runRow(run({ engineName: null, outcome: 'success', endedAt: '2026-12-04T21:12:18' }), now).subtitle).toBe('Ensemble agent · 18s · HomeServer');
  });

  it("shows the logo of the agent that ran it, Ensemble's own when unnamed", () => {
    expect(runRow(run({ engineName: 'Claude Code' }), now).agent).toBe('claude-code');
    expect(runRow(run({ engineName: 'Gemini CLI' }), now).agent).toBe('gemini');
    expect(runRow(run({ engineName: null }), now).agent).toBe('ensemble');
  });

  it("adds a routine's latest run as a row, and none before its first run", () => {
    expect(routineRow(routine({}))).toBeNull();
    const row = routineRow(routine({ lastRunAt: '2026-12-04T08:00:00', lastStatus: 'ok' }));
    expect(row).toMatchObject({ kind: 'routine', state: 'done', subtitle: 'Routine' });
    expect(routineRow(routine({ lastRunAt: '2026-12-04T08:00:00', lastStatus: 'failed' }))?.subtitle).toBe('Routine · failed');
  });

  it('filters by kind and search text', () => {
    const rows = [runRow(run({ id: 'a' }), now), runRow(run({ id: 'b', where: 'server', title: 'Cloud thing' }), now), routineRow(routine({ lastRunAt: '2026-12-04T08:00:00' }))!];
    expect(rows.filter((r) => matchesFilter(r, 'agents', '')).length).toBe(1);
    expect(rows.filter((r) => matchesFilter(r, 'cloud', '')).map((r) => r.title)).toEqual(['Cloud thing']);
    expect(rows.filter((r) => matchesFilter(r, 'routines', '')).map((r) => r.title)).toEqual(['Morning brief']);
    expect(rows.filter((r) => matchesFilter(r, 'all', 'morning')).map((r) => r.title)).toEqual(['Morning brief']);
  });

  it('groups by day, newest first', () => {
    const rows = [
      runRow(run({ id: 'old', startedAt: '2026-12-03T16:02:00', endedAt: 'x', outcome: 'success' }), now),
      runRow(run({ id: 'new', startedAt: '2026-12-04T21:12:00' }), now),
      runRow(run({ id: 'older', startedAt: '2026-11-30T09:00:00', endedAt: 'x', outcome: 'success' }), now),
    ];
    const groups = groupByDay(rows, now);
    expect(groups.map((g) => g.title)).toEqual(['Today', 'Yesterday', 'Mon 30 Nov']);
    expect(dayTitle('2026-12-04T00:01:00', now)).toBe('Today');
    expect(clockTime('2026-12-04T08:00:00')).toBe('08:00');
  });

  it("sums up today's runs for the More row", () => {
    const rows = [
      runRow(run({ id: '1', jobStatus: 'running' }), now),
      runRow(run({ id: '2', outcome: 'cancelled', endedAt: 'x' }), now),
      runRow(run({ id: '3', outcome: 'success', endedAt: 'x' }), now),
      runRow(run({ id: '4', outcome: 'success', startedAt: '2026-12-03T10:00:00', endedAt: 'x' }), now),
    ];
    expect(runsSummary(rows, now)).toBe('3 today · 1 running · 1 stopped');
    expect(runsSummary([], now)).toBe('None today');
  });
});

describe('routines', () => {
  it('says when it last ran', () => {
    expect(ranAtLabel('2026-12-04T08:00:00', now)).toBe('Today 08:00');
    expect(ranAtLabel('2026-12-03T17:00:00', now)).toBe('Yesterday');
    expect(ranAtLabel('2026-11-30T09:00:00', now)).toBe('Mon');
    expect(ranAtLabel('2026-11-20T09:00:00', now)).toBe('20 Nov');
  });

  it('writes the line under a card', () => {
    expect(lastRunLine(routine({ lastRunAt: '2026-12-04T08:00:00', lastStatus: 'ok', lastSummary: '4 tasks due' }), now)).toEqual({ prefix: 'Today 08:00', text: '4 tasks due' });
    expect(lastRunLine(routine({ status: 'paused' }), now)).toEqual({ prefix: 'Paused', text: '' });
    expect(lastRunLine(routine({}), now)).toEqual({ prefix: 'Not run yet', text: '' });
    expect(lastRunLine(routine({ lastStatus: 'running' }), now)).toEqual({ prefix: 'Now', text: 'Running' });
    expect(lastRunLine(routine({ lastRunAt: '2026-12-04T08:00:00', lastStatus: 'failed' }), now).text).toBe('Failed. Open it to see why.');
  });

  it('says when it runs next', () => {
    expect(nextRunLine({ status: 'active', nextRunAt: '2026-12-05T08:00:00' }, now)).toBe('Next run tomorrow at 08:00');
    expect(nextRunLine({ status: 'active', nextRunAt: '2026-12-04T23:00:00' }, now)).toBe('Next run today at 23:00');
    expect(nextRunLine({ status: 'active', nextRunAt: '2026-12-07T09:00:00' }, now)).toBe('Next run Monday at 09:00');
    expect(nextRunLine({ status: 'paused', nextRunAt: null }, now)).toBe('Paused. It will not run until you turn it on.');
  });
});

describe('recap, pairing and settings', () => {
  it('numbers ISO weeks', () => {
    expect(isoWeek('2026-11-30')).toBe(49);
    expect(isoWeek('2026-12-06')).toBe(49);
    expect(isoWeek('2027-01-01')).toBe(53);
    expect(isoWeek('2026-01-01')).toBe(1);
  });

  it('shows the pairing code and the time left', () => {
    expect(formatPairingCode('k7np4h2q')).toBe('K7NP-4H2Q');
    const at = new Date('2026-12-04T10:00:00Z').getTime();
    expect(timeLeft('2026-12-04T10:09:41Z', at)).toBe('9:41 left');
    expect(timeLeft('2026-12-04T10:00:00Z', at)).toBeNull();
  });

  it('labels quiet hours and connections', () => {
    expect(quietHoursLabel({ enabled: true, from: '23:00', until: '07:00' })).toBe('Quiet 23:00–07:00');
    expect(quietHoursLabel({ enabled: false, from: '23:00', until: '07:00' })).toBe('Off');
    expect(connectionsLabel([{ id: 'g', label: 'GitHub', configured: true }, { id: 'o', label: 'Google', configured: true }, { id: 'n', label: 'Notion', configured: false }])).toBe('GitHub, Google');
    expect(connectionsLabel([])).toBe('None');
    expect(connectionsLabel(['A', 'B', 'C', 'D'].map((label) => ({ id: label, label, configured: true })))).toBe('A, B +2');
  });

  it('merges a settings change into the cached settings', () => {
    const current: Settings = { appearance: { theme: 'dark', accent: 'x' }, quietHours: { enabled: true, from: '23:00', until: '07:00' }, assistant: { model: 'm' }, orchestration: { runWithoutAsking: false, maxConcurrentJobs: 3 } };
    const next = mergeSettings(current, { orchestration: { runWithoutAsking: true } });
    expect(next.orchestration).toEqual({ runWithoutAsking: true, maxConcurrentJobs: 3 });
    expect(next.appearance).toEqual({ theme: 'dark', accent: 'x' });
  });
});

describe('run detail', () => {
  it('reads the title from the task and the agent and status from the job', () => {
    const { toRunDetail } = jest.requireActual<typeof import('./runs')>('./runs');
    const detail = toRunDetail({
      run: { id: 'r1', task: { id: 't1', title: 'Board columns swipe' }, outcome: null, error: null, requestedModel: 'gpt', startedAt: '2026-12-04T10:00:00Z', endedAt: null, steps: [] },
      job: { id: 'j1', status: 'running', engineName: 'Codex', where: 'device', deviceName: 'HomeServer', files: [], results: [] },
    });
    expect(detail.run).toMatchObject({ title: 'Board columns swipe', jobId: 'j1', jobStatus: 'running', engineName: 'Codex', deviceName: 'HomeServer', model: 'gpt' });
    expect(runState(detail.run)).toBe('running');
    const bare = toRunDetail({ run: { id: 'r2', task: null, outcome: 'failed', error: 'x', startedAt: 'a', endedAt: 'b', steps: [] }, job: { id: 'j2', status: 'odd', files: [], results: [] } });
    expect(bare.run).toMatchObject({ title: 'Run', jobStatus: null, engineName: null });
  });

  it('copies the pairing code as the computer takes it', () => {
    const { rawPairingCode } = jest.requireActual<typeof import('./pairing')>('./pairing');
    expect(rawPairingCode('K7NP-4H2Q')).toBe('K7NP4H2Q');
    expect(rawPairingCode('k7np4h2q')).toBe('K7NP4H2Q');
  });
});
