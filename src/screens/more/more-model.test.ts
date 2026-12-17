import type { RunRow } from '@/api/hub/runs-view';

import { daySummary, moreGlance, runsTag } from './more-model';

const NOW = new Date('2026-12-17T15:00:00');

function row(state: RunRow['state'], at: string): RunRow {
  return { key: `${state}-${at}`, kind: 'agent', agent: 'ensemble', title: 'Run', state, subtitle: '', at, href: '/more/runs' };
}

describe('moreGlance', () => {
  it('counts today, running, stopped, waiting and routines on', () => {
    const rows = [
      row('done', '2026-12-17T09:00:00'),
      row('failed', '2026-12-17T10:00:00'),
      row('stopped', '2026-12-17T11:00:00'),
      row('running', '2026-12-17T14:00:00'),
      row('waiting', '2026-12-16T14:00:00'),
      row('failed', '2026-12-16T09:00:00'),
    ];
    const glance = moreGlance(rows, [{ status: 'active' }, { status: 'paused' }, { status: 'active' }], NOW);
    expect(glance).toEqual({ today: 4, running: 1, stopped: 2, waiting: 1, routinesOn: 2 });
  });
});

describe('runsTag', () => {
  const base = { today: 3, running: 0, stopped: 0, waiting: 0, routinesOn: 0 };
  it('puts waiting on you first, in amber', () => {
    expect(runsTag({ ...base, waiting: 1, stopped: 2, running: 1 })).toEqual({ label: '1 waiting', tone: 'amber' });
  });
  it('then stopped, then running', () => {
    expect(runsTag({ ...base, stopped: 2, running: 1 })).toEqual({ label: '2 stopped', tone: 'red' });
    expect(runsTag({ ...base, running: 1 })).toEqual({ label: '1 running', tone: 'blue' });
  });
  it('shows nothing when all is quiet', () => {
    expect(runsTag(base)).toBeNull();
  });
});

describe('daySummary', () => {
  it('names what still needs a look', () => {
    expect(daySummary([row('running', 'a'), row('failed', 'b'), row('done', 'c')])).toBe('1 running · 1 failed');
  });
  it('counts finished runs when nothing else is going on', () => {
    expect(daySummary([row('done', 'a'), row('done', 'b')])).toBe('2 finished');
  });
});
