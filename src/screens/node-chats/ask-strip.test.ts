import { askLine, waitingAsks } from './ask-strip-model';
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
