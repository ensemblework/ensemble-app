import { waitingRooms } from '@/api/node/bootstrap';
import { mockBootstrap } from '@/mocks/node';

import { chatRows, crewSubtitle, unreadConversations } from './chat-list';
import { buildTimeline, dayLabel, toolsSummary, type NodeInfo } from './timeline';

const NOW = new Date(2026, 11, 4, 10, 0);

test('the chats list: newest first, crews with their nodes, empty chats last', () => {
  const rows = chatRows(mockBootstrap, new Map(), 'all', NOW);
  expect(rows.map((row) => row.title).slice(0, 5)).toEqual(['steam-buy', 'Flight-booking', 'Researcher', 'EnsembleWork', 'browse-amazon']);
  expect(rows[0]).toMatchObject({ time: '3d', empty: false });
  const crew = rows.find((row) => row.kind === 'crew')!;
  expect(crew.members.map((member) => member.name)[0]).toBe('TechLead');
  expect(crew.locked).toBe(true);
  expect(rows[rows.length - 1]).toMatchObject({ preview: 'Start a conversation', empty: true, time: '' });
});

test('unread counts and the Unread and Groups filters', () => {
  expect(unreadConversations(mockBootstrap.rooms)).toBe(1);
  expect(chatRows(mockBootstrap, new Map(), 'unread', NOW).map((row) => [row.title, row.unread])).toEqual([['Researcher', 2]]);
  expect(chatRows(mockBootstrap, new Map(), 'groups', NOW).map((row) => row.title)).toEqual(['EnsembleWork']);
  const hidden = { ...mockBootstrap, rooms: mockBootstrap.rooms.map((room) => (room.kind === 'crew' ? { ...room, kind: 'task' as const, unread: 4 } : room)) };
  expect(unreadConversations(hidden.rooms)).toBe(1);
  expect(chatRows(hidden, new Map(), 'all', NOW).some((row) => row.title === 'EnsembleWork')).toBe(false);
});

test('what waits for me marks its room', () => {
  const waiting = waitingRooms({
    approvals: [
      { id: 'a1', roomId: 'r5', createdAt: '2026-11-30T17:53:00Z', data: { type: 'run_decision', jobId: 'job-1' } },
      { id: 'a2', roomId: 'r5', createdAt: '2026-11-30T17:54:00Z' },
    ],
    runs: [
      { roomId: 'r5', status: 'waiting_approval', jobId: 'job-1' },
      { roomId: 'r2', status: 'waiting_approval', jobId: 'job-2' },
      { roomId: 'r4', status: 'running', jobId: 'job-3' },
    ],
  });
  expect([...waiting]).toEqual([
    ['r5', 2],
    ['r2', 1],
  ]);
  expect(chatRows(mockBootstrap, waiting, 'all', NOW).find((row) => row.title === 'Flight-booking')?.waiting).toBe(2);
});

test('a crew says how many nodes it has and who leads', () => {
  const crew = mockBootstrap.rooms.find((room) => room.kind === 'crew')!;
  expect(crewSubtitle(crew)).toBe('5 nodes · TechLead leads');
});

const researcher: NodeInfo = { id: 'n', name: 'Researcher', handle: 'researcher', face: {} };
const at = (minute: number, hour = 16, day = 30) => new Date(2026, 10, day, hour, minute).toISOString();
const msg = (id: string, createdAt: string, extra: object = {}) => ({
  id,
  roomId: 'r',
  seq: Number(id.replace(/\D/g, '')),
  authorKind: 'node' as const,
  authorAccountId: 'me',
  authorNodeId: 'n',
  kind: 'text',
  body: id,
  data: {},
  private: false,
  clientId: null,
  createdAt,
  ...extra,
});

test('the timeline groups runs, marks days, and shows drafts last', () => {
  const nodes = new Map([['n', researcher]]);
  const items = buildTimeline(
    [
      msg('m1', at(49, 15), { authorKind: 'human', authorNodeId: null }),
      msg('m2', at(2)),
      msg('m3', at(3), { data: { tools: [{ id: 't', name: 'Search papers', state: 'ok' }] } }),
      msg('m4', at(4), { kind: 'approval', data: { status: 'approved' } }),
      msg('m5', at(5), { authorKind: 'system', authorNodeId: null, kind: 'status' }),
      msg('m6', at(6), { planId: 'p1' }),
      msg('m6q', at(6), { planId: 'p1', kind: 'approval', data: { type: 'run_decision', status: 'pending' } }),
      msg('m7', at(0, 9, 1)),
    ],
    [{ id: 'turn:t', roomId: 'r', nodeId: 'n', pending: true, text: 'Writ', tools: [] }],
    nodes,
    'me',
    NOW,
  );
  // A plan's run card (m6) is left out; a plan step's question (m6q) stays in the chat until it is answered.
  expect(items.map((item) => item.type)).toEqual(['day', 'own', 'node', 'node', 'approval', 'system', 'approval', 'day', 'node', 'draft']);
  const [, own, first, second] = items;
  expect(own).toMatchObject({ showTime: true });
  expect(first).toMatchObject({ showHeader: true, tail: false });
  expect(second).toMatchObject({ showHeader: false, tail: true, tools: [{ name: 'Search papers' }] });
  expect(items[4]).toMatchObject({ state: 'allowed' });
  expect(items[0]).toMatchObject({ label: 'Monday 30 November' });
});

test('day pills read as drawn, with the year only when it is another year', () => {
  expect(dayLabel(new Date(2026, 10, 26).toISOString(), NOW)).toBe('Thursday 26 November');
  expect(dayLabel(new Date(2025, 10, 26).toISOString(), NOW)).toBe('Wednesday 26 November 2025');
});

test('tools are summed up with their distinct names and failures', () => {
  expect(
    toolsSummary([
      { name: 'Deep research', state: 'ok' },
      { name: 'Search papers', state: 'ok' },
      { name: 'Deep research', state: 'ok' },
      { name: 'Start session', state: 'failed' },
    ]),
  ).toEqual({ count: 4, names: 'Deep research, Search papers, Start session', failed: 1 });
});

test('an approval just before its node reply goes inside that reply', () => {
  const nodes = new Map([['n', researcher]]);
  const items = buildTimeline(
    [msg('m1', at(30, 14), { kind: 'approval', data: { status: 'approved' } }), msg('m2', at(30, 14)), msg('m3', at(31, 14), { kind: 'approval', data: { status: 'pending' } })],
    [],
    nodes,
    'me',
    NOW,
  );
  expect(items.map((item) => item.type)).toEqual(['day', 'node', 'approval']);
  expect(items[1]).toMatchObject({ showHeader: true, cards: [{ state: 'allowed', message: { id: 'm1' } }] });
  expect(items[2]).toMatchObject({ state: 'pending' });
});
