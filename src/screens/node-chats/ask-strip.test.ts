import { askLine, stripEntries, waitingAsks } from './ask-strip-model';
import { buildTimeline, type NodeInfo } from './timeline';

const node: NodeInfo = { id: 'n', name: 'Researcher', handle: 'researcher', face: {} };
const at = (minute: number) => new Date(2026, 11, 15, 9, minute).toISOString();
const card = (seq: number, data: Record<string, unknown>, extra: object = {}) => ({
  id: `c${seq}`,
  roomId: 'r',
  seq,
  authorKind: 'node' as const,
  authorAccountId: 'me',
  authorNodeId: 'n',
  kind: 'approval',
  body: `Card ${seq}`,
  data,
  private: true,
  clientId: null,
  createdAt: at(seq),
  ...extra,
});

test('the strip lists my questions still waiting here, oldest first, a plan step\'s too', () => {
  const items = buildTimeline(
    [
      card(1, { type: 'computer', status: 'pending', title: 'Open vercel.com' }),
      card(2, { type: 'post', status: 'posted' }),
      card(3, { type: 'run_decision', status: 'pending', title: 'Run npm test?' }, { planId: 'plan-1' }),
      card(4, { type: 'tools', status: 'pending' }, { authorAccountId: 'ben' }),
      card(5, { type: 'device_code', status: 'pending' }),
      card(6, { type: 'post', status: 'pending' }),
    ],
    [],
    new Map([['n', node]]),
    'me',
  );
  // Answered here a moment ago: it leaves at once, before the server's copy says so.
  const asks = waitingAsks(items, 'me', { c6: { status: 'posted', answeredAt: at(9) } });
  expect(asks.map((row) => row.id)).toEqual(['c1', 'c3']);
  expect(askLine(asks[1]!)).toBe('Card 3 · Run npm test?');
  expect(waitingAsks(items, 'me', {}).map((row) => row.id)).toEqual(['c1', 'c3', 'c6']);
});

test('the strip counts what Ensemble\'s Needs me counts: not a card whose answer is being carried out', () => {
  const items = buildTimeline(
    [
      card(1, { type: 'tools', status: 'applying' }),
      card(2, { type: 'login', status: 'working' }),
      card(3, { type: 'login', status: 'needs_code' }),
      card(4, { type: 'run_decision', status: 'running' }),
      card(5, { type: 'secret', status: 'saving', savingAt: new Date(Date.now() - 5_000).toISOString() }),
      card(6, { type: 'secret', status: 'saving', savingAt: new Date(Date.now() - 120_000).toISOString() }),
    ],
    [],
    new Map([['n', node]]),
    'me',
  );
  expect(waitingAsks(items, 'me', {}).map((row) => row.id)).toEqual(['c2', 'c3', 'c6']);
});

test('the strip also lists questions not loaded here, and runs waiting with no card; a card the feed no longer lists is read again', () => {
  const loaded = [card(5, { type: 'post', status: 'pending' }), card(7, { type: 'run_decision', status: 'pending', jobId: 'job-7' })];
  const activity = {
    approvals: [
      { ...card(2, { type: 'tools', status: 'pending' }), id: 'old' },
      { ...card(3, { type: 'tools', status: 'pending' }), id: 'elsewhere', roomId: 'other' },
      loaded[1]!,
    ],
    runs: [
      { roomId: 'r', status: 'waiting_approval', jobId: 'job-7', messageId: 'run-7' },
      { roomId: 'r', status: 'waiting_approval', jobId: 'job-9', messageId: 'run-9', title: 'Deploy the docs' },
      { roomId: 'r', status: 'running', jobId: 'job-8', messageId: 'run-8' },
    ],
  };
  const entries = stripEntries({ loaded, activity, roomId: 'r', meId: 'me', local: {} });
  expect(entries.cards.map((row) => row.id)).toEqual(['old', 'c5', 'c7']);
  expect(entries.runs).toEqual([{ jobId: 'job-9', title: 'Deploy the docs' }]);
  expect(entries.stale).toEqual(['c5']);
  expect(stripEntries({ loaded, activity: undefined, roomId: 'r', meId: 'me', local: {} }).stale).toEqual([]);
});
