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
  expect(asks.map((row) => row.id)).toEqual(['c1', 'c3', 'c5']);
  expect(askLine(asks[1]!)).toBe('Card 3 · Run npm test?');
  expect(waitingAsks(items, 'me', {}).map((row) => row.id)).toEqual(['c1', 'c3', 'c5', 'c6']);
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

const decision = (id: string, jobId: string, extra: object = {}) => ({
  id,
  source: 'ensemble',
  event: 'permission',
  toolName: 'Bash',
  title: `Question ${id}`,
  detail: { jobId },
  cwd: null,
  sessionId: jobId,
  canAnswer: true,
  status: 'pending',
  requestedAt: at(1),
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  ...extra,
});
const run = (jobId: string) => ({ roomId: 'r', status: 'waiting_approval', jobId, messageId: `run-${jobId}` });

test('the strip also lists questions not loaded here, and a run\'s question Needs me lists with no card here; a card the feed no longer lists is read again', () => {
  const loaded = [card(5, { type: 'post', status: 'pending' }), card(7, { type: 'run_decision', status: 'pending', jobId: 'job-7', decisionId: 'd7' })];
  const activity = {
    approvals: [{ ...card(2, { type: 'tools', status: 'pending' }), id: 'old' }, { ...card(3, { type: 'tools', status: 'pending' }), id: 'elsewhere', roomId: 'other' }, loaded[1]!],
    runs: [run('job-7'), run('job-8'), run('job-9')],
  };
  const decisions = [
    decision('d7', 'job-7'), // its card is here
    decision('d8', 'job-8', { detail: { jobId: 'job-8', heldForLead: { nodeId: 'lead', turnId: 't', at: at(1) } } }), // held for the plan's lead: waits on nobody
    decision('d9', 'job-9'), // no card here: an entry
    decision('d10', 'job-10'), // not a run of this chat
  ];
  const entries = stripEntries({ loaded, loadedCards: loaded, activity, decisions, roomId: 'r', meId: 'me', local: {} });
  expect(entries.cards.map((row) => row.id)).toEqual(['old', 'c5', 'c7']);
  expect(entries.decisions.map((row) => row.id)).toEqual(['d9']);
  expect(entries.stale).toEqual(['c5']);
  expect(stripEntries({ loaded, loadedCards: [], activity: undefined, decisions: undefined, roomId: 'r', meId: 'me', local: {} }).stale).toEqual([]);
});

test('a copy loaded here, settled or not, is the truth over a stale activity row; one answered here is not listed', () => {
  // The feed still lists "old" and "mine" as pending; the chat has "old" answered, and "mine" was answered on this phone.
  const activity = { approvals: [{ ...card(2, { type: 'tools', status: 'pending' }), id: 'old' }, { ...card(3, { type: 'tools', status: 'pending' }), id: 'mine' }], runs: [] };
  const entries = stripEntries({ loaded: [], loadedCards: [{ ...card(2, { type: 'tools', status: 'applied' }), id: 'old' }], activity, decisions: [], roomId: 'r', meId: 'me', local: { mine: { status: 'applying', answeredAt: at(4) } } });
  expect(entries.cards).toEqual([]);
});

test('a run\'s question whose card here is already answered is no entry of its own', () => {
  const answered = card(4, { type: 'run_decision', status: 'answered', decisionId: 'd4', jobId: 'job-4' });
  const entries = stripEntries({ loaded: [], loadedCards: [answered], activity: { approvals: [], runs: [run('job-4')] }, decisions: [decision('d4', 'job-4')], roomId: 'r', meId: 'me', local: {} });
  expect(entries.decisions).toEqual([]);
});
