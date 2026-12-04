import type { Decision } from './decisions';
import { applyArea, applyError, applySummary, heldWrites, toolTitle, type ApplyItem } from './decisions-apply-view';
import { needsMeList, positionOf } from './decisions-list';
import type { NodeCard } from './decisions-node';
import type { WaitingTask } from './decisions-waiting';

function decision(id: string, partial: Partial<Decision> = {}): Decision {
  return {
    id,
    source: 'claude',
    event: 'permission',
    toolName: 'Bash',
    title: id,
    detail: null,
    cwd: null,
    canAnswer: true,
    status: 'pending',
    requestedAt: '2026-12-04T18:00:00.000Z',
    expiresAt: '2026-12-05T18:00:00.000Z',
    ...partial,
  };
}

const apply: ApplyItem = {
  id: 'c1:m1',
  routineId: 'r1',
  title: 'Morning brief',
  conversationId: 'c1',
  calls: [{ id: 'k1', name: 'hub_move_tasks', summary: 'Move 3 cards to Done', area: 'tasks', input: {}, error: null }],
  createdAt: '2026-12-04T17:30:00.000Z',
};
const node: NodeCard = { id: 'n1', roomId: 'room', createdAt: '2026-12-04T17:00:00.000Z', data: { type: 'login' }, origin: null };
const waiting: WaitingTask = { id: 'w1', title: 'Pick a logo', status: 'blocked', updatedAt: '2026-12-01T10:00:00.000Z' };

const sources = {
  decisions: [
    decision('older', { requestedAt: '2026-12-04T17:51:00.000Z', event: 'question' }),
    decision('newer', { requestedAt: '2026-12-04T17:58:00.000Z' }),
    decision('theirs', { canAnswer: false }),
  ],
  nodeCards: [node],
  apply: [apply],
  waiting: [waiting],
};

test('newest first, blocked tasks last, and each filter counted', () => {
  const list = needsMeList(sources);
  expect(list.items.map((item) => item.key)).toEqual(['decision:newer', 'decision:older', 'apply:c1:m1', 'node:n1', 'waiting:w1']);
  expect(list.counts).toEqual({ all: 5, approvals: 2, replies: 1, apply: 1 });
  expect(list.observe.map((view) => view.id)).toEqual(['theirs']);
});

test('a filter keeps its own kind and hides what someone else answers', () => {
  expect(needsMeList(sources, 'approvals').items.map((item) => item.key)).toEqual(['decision:newer', 'node:n1']);
  expect(needsMeList(sources, 'replies').items.map((item) => item.key)).toEqual(['decision:older']);
  expect(needsMeList(sources, 'apply').items.map((item) => item.key)).toEqual(['apply:c1:m1']);
  expect(needsMeList(sources, 'apply').observe).toEqual([]);
  expect(needsMeList(sources, 'apply').counts.all).toBe(5);
});

test('a request knows where it stands', () => {
  const list = needsMeList(sources);
  expect(positionOf(list, 'older')).toEqual({ index: 2, total: 5 });
  expect(positionOf(list, 'theirs')).toBeNull();
});

test("held writes are the latest reply's writes waiting for Apply, or failed on an earlier Apply", () => {
  const messages = [
    { id: 'm0', role: 'assistant', createdAt: '1', toolCalls: [{ id: 'old', name: 'hub_create_tasks', state: 'awaiting_approval' }] },
    { id: 'm1', role: 'user', createdAt: '2', toolCalls: null },
    {
      id: 'm2',
      role: 'assistant',
      createdAt: '3',
      toolCalls: [
        { id: 'a', name: 'hub_list_tasks', state: 'ok', isWrite: false },
        { id: 'b', name: 'hub_move_tasks', state: 'awaiting_approval', summary: ' Move 3 cards to Done ', area: 'tasks', input: { ids: ['1'] } },
        { id: 'c', name: 'hub_read', state: 'awaiting_approval', isWrite: false },
        { id: 'd', name: 'hub_create_page', state: 'failed', summary: 'Page limit reached', error: 'Page limit reached' },
        { id: 'e', name: 'hub_update_task', state: 'ok' },
      ],
    },
  ];
  expect(heldWrites(messages)).toEqual({
    messageId: 'm2',
    createdAt: '3',
    calls: [
      { id: 'b', name: 'hub_move_tasks', summary: 'Move 3 cards to Done', area: 'tasks', input: { ids: ['1'] }, error: null },
      { id: 'd', name: 'hub_create_page', summary: 'Create page', area: null, input: {}, error: 'Page limit reached' },
    ],
  });
  expect(toolTitle('hub_move_tasks')).toBe('Move tasks');
  expect(heldWrites([messages[0]!, { id: 'm3', role: 'assistant', createdAt: '4', toolCalls: [] }])).toBeNull();
});

test('an Apply card says what changes and where', () => {
  expect(applyArea(apply)).toBe('Ensemble board');
  expect(applySummary(apply)).toBe('Move 3 cards to Done');
  const two = { ...apply, calls: [...apply.calls, { id: 'k2', name: 'hub_create_page', summary: 'Create a page', area: 'pages', input: {}, error: 'Page limit reached' }] };
  expect(applySummary(two)).toBe('Move 3 cards to Done and 1 more change');
  expect(applyError(apply)).toBeNull();
  expect(applyError(two)).toBe('Page limit reached');
});
