import type { QueryKey } from '@tanstack/react-query';

import { nodeKeys } from './bootstrap';
import { applyNodeStatus, applyNodeStreamEvent, dropDraftsFor, endDrafts, mergeNodeFrame, pruneDrafts, pruneStatuses, settleDrafts, statusAfterMessage, STALE_STATUS_MS, type NodeLiveMessage } from './frames';
import type { MessagePage } from './messages-cache';
import type { NodeMessage } from './messages-schema';

function fakeClient() {
  const stored = new Map<string, unknown>();
  return {
    stored,
    getQueryData: (key: QueryKey) => stored.get(JSON.stringify(key)),
    setQueryData: (key: QueryKey, data: unknown) => {
      stored.set(JSON.stringify(key), data);
    },
  };
}

const frame = (type: string, extra: object, turnId = 't1') => ({ roomId: 'r', nodeId: 'n', turnId, frame: { type, ...extra } });

const reply = (extra: Partial<NodeMessage> = {}): NodeMessage => ({
  id: 'm9',
  roomId: 'r',
  seq: 9,
  authorKind: 'node',
  authorAccountId: 'me',
  authorNodeId: 'n',
  kind: 'text',
  body: 'Hello there',
  data: { turnId: 't1' },
  private: false,
  clientId: null,
  createdAt: '2026-11-30T12:00:00.000Z',
  ...extra,
});

test('a streaming reply survives a refetch of the messages', () => {
  const client = fakeClient();
  client.setQueryData(nodeKeys.messages('r'), { messages: [], hasOlder: false } satisfies MessagePage);
  applyNodeStreamEvent(client, 'node.frame', frame('delta', { text: 'Hel' }));
  // The list is read again mid-reply: a new array lands under the messages key.
  client.setQueryData(nodeKeys.messages('r'), { messages: [reply({ id: 'm1', seq: 1, authorKind: 'human', authorNodeId: null, data: {} })], hasOlder: false });
  applyNodeStreamEvent(client, 'node.frame', frame('delta', { text: 'lo' }));
  expect(client.getQueryData(nodeKeys.drafts('r'))).toEqual([expect.objectContaining({ id: 'turn:t1', text: 'Hello', pending: true })]);
});

test('the final message replaces the draft and lands in the loaded thread', () => {
  const client = fakeClient();
  client.setQueryData(nodeKeys.messages('r'), { messages: [], hasOlder: false } satisfies MessagePage);
  applyNodeStreamEvent(client, 'node.frame', frame('delta', { text: 'Hello' }));
  expect(applyNodeStreamEvent(client, 'node.message', reply())).toBe(false);
  expect(client.getQueryData(nodeKeys.drafts('r'))).toEqual([]);
  expect((client.getQueryData(nodeKeys.messages('r')) as MessagePage).messages.map((row) => row.id)).toEqual(['m9']);
});

test('a card the turn posts on the way keeps the draft; another turn does not end it', () => {
  const drafts = mergeNodeFrame([], frame('delta', { text: 'Working' })) as NodeLiveMessage[];
  expect(dropDraftsFor(drafts, reply({ kind: 'approval' }))).toBe(drafts);
  expect(dropDraftsFor(drafts, reply({ data: { turnId: 'other' } }))).toBe(drafts);
  expect(dropDraftsFor(drafts, reply({ authorNodeId: 'someone-else' }))).toBe(drafts);
  expect(dropDraftsFor(drafts, reply({ data: {} }))).toEqual([]);
});

test('an idle node ends its draft, and an ended draft goes after a while', () => {
  const client = fakeClient();
  applyNodeStreamEvent(client, 'node.frame', frame('delta', { text: 'Hi' }));
  applyNodeStreamEvent(client, 'node.status', { roomId: 'r', nodeId: 'n', state: 'idle' }, 1000);
  const ended = client.getQueryData(nodeKeys.drafts('r')) as NodeLiveMessage[];
  expect(ended[0]?.endedAt).toBe(1000);
  expect(pruneDrafts(ended, 2000)).toBe(ended);
  expect(pruneDrafts(ended, 1000 + 20_000)).toEqual([]);
  // Thinking again before it went: the next frame clears the mark.
  expect((mergeNodeFrame(ended, frame('delta', { text: '!' }))[0] as NodeLiveMessage).endedAt).toBeUndefined();
  expect(endDrafts(ended, 'n', 5000)).toBe(ended);
});

test('a refetch that already has the reply settles its draft', () => {
  const drafts = mergeNodeFrame([], frame('delta', { text: 'Hello' })) as NodeLiveMessage[];
  expect(settleDrafts(drafts, [reply()])).toEqual([]);
  expect(settleDrafts(drafts, [reply({ data: { turnId: 'other' } })])).toBe(drafts);
});

test('a frame naming the message that started its turn still streams; unknown frames change nothing', () => {
  const client = fakeClient();
  expect(applyNodeStreamEvent(client, 'node.frame', frame('done', {}))).toBe(true);
  expect(client.getQueryData(nodeKeys.drafts('r'))).toBeUndefined();
  // brain.ts sends `threadRootId` (the person's message) on nearly every reply.
  expect(applyNodeStreamEvent(client, 'node.frame', { ...frame('delta', { text: 'x' }), threadRootId: 'm1', private: false })).toBe(true);
  expect(client.getQueryData(nodeKeys.drafts('r'))).toEqual([expect.objectContaining({ text: 'x' })]);
  expect(applyNodeStreamEvent(client, 'node.message', { nonsense: true })).toBe(false);
  expect(applyNodeStreamEvent(client, 'decision', {})).toBe(false);
});

describe('what a node is doing (`node.status`)', () => {
  const status = (state: string, extra: object = {}) => ({ roomId: 'r', nodeId: 'n', state, ...extra });
  const statuses = (client: ReturnType<typeof fakeClient>) => client.getQueryData(nodeKeys.live('r'));

  test('thinking shows at once, before any words', () => {
    const client = fakeClient();
    applyNodeStreamEvent(client, 'node.status', status('thinking'), 1000);
    expect(statuses(client)).toEqual([{ nodeId: 'n', state: 'thinking', cardId: null, at: 1000 }]);
  });

  test('waiting names its card, and keeps the words written so far', () => {
    const client = fakeClient();
    applyNodeStreamEvent(client, 'node.frame', frame('delta', { text: 'Checking' }), 1000);
    applyNodeStreamEvent(client, 'node.status', status('waiting', { cardId: 'card-1' }), 2000);
    expect(statuses(client)).toEqual([{ nodeId: 'n', state: 'waiting', cardId: 'card-1', at: 2000 }]);
    const drafts = client.getQueryData(nodeKeys.drafts('r')) as NodeLiveMessage[];
    expect(drafts[0]!.text).toBe('Checking');
    expect(drafts[0]!.endedAt).toBeUndefined();
  });

  test('answered, the server says thinking again; idle ends it and the draft', () => {
    const client = fakeClient();
    applyNodeStreamEvent(client, 'node.status', status('waiting', { cardId: 'card-1' }), 1000);
    applyNodeStreamEvent(client, 'node.status', status('thinking'), 2000);
    expect(statuses(client)).toEqual([{ nodeId: 'n', state: 'thinking', cardId: null, at: 2000 }]);
    applyNodeStreamEvent(client, 'node.frame', frame('delta', { text: 'Done' }), 2500);
    applyNodeStreamEvent(client, 'node.status', status('idle'), 3000);
    expect(statuses(client)).toEqual([]);
    expect((client.getQueryData(nodeKeys.drafts('r')) as NodeLiveMessage[])[0]!.endedAt).toBe(3000);
  });

  test('a node waiting on a card still waits when a parallel tool call streams in', () => {
    const client = fakeClient();
    applyNodeStreamEvent(client, 'node.status', status('waiting', { cardId: 'card-1' }), 1000);
    applyNodeStreamEvent(client, 'node.frame', frame('tool', { call: { id: 'c2', name: 'search', state: 'ok' } }), 2000);
    expect(statuses(client)).toEqual([{ nodeId: 'n', state: 'waiting', cardId: 'card-1', at: 1000 }]);
    // Its next status ends the wait.
    applyNodeStreamEvent(client, 'node.status', status('thinking'), 3000);
    expect(statuses(client)).toEqual([{ nodeId: 'n', state: 'thinking', cardId: null, at: 3000 }]);
  });

  test('a frame means it is thinking; its reply landing ends that', () => {
    const client = fakeClient();
    client.setQueryData(nodeKeys.messages('r'), { messages: [], hasOlder: false } satisfies MessagePage);
    applyNodeStreamEvent(client, 'node.frame', frame('delta', { text: 'Hel' }), 1000);
    expect(statuses(client)).toEqual([expect.objectContaining({ nodeId: 'n', state: 'thinking' })]);
    applyNodeStreamEvent(client, 'node.message', reply(), 2000);
    expect(statuses(client)).toEqual([]);
  });

  test('a card from the node does not end its work; other nodes keep theirs', () => {
    let list = applyNodeStatus([], { nodeId: 'n', state: 'thinking' }, 1);
    list = applyNodeStatus(list, { nodeId: 'm', state: 'thinking' }, 1);
    expect(statusAfterMessage(list, { authorNodeId: 'n', kind: 'approval' })).toBe(list);
    expect(statusAfterMessage(list, { authorNodeId: 'n', kind: 'text' }).map((row) => row.nodeId)).toEqual(['m']);
    // A waiting node stays waiting when it posts a line.
    const waiting = applyNodeStatus([], { nodeId: 'n', state: 'waiting', cardId: 'c' }, 1);
    expect(statusAfterMessage(waiting, { authorNodeId: 'n', kind: 'text' })).toBe(waiting);
  });

  test('a working row nothing renewed for ten minutes goes; a wait stays', () => {
    const list = [
      { nodeId: 'n', state: 'thinking' as const, cardId: null, at: 0 },
      { nodeId: 'm', state: 'waiting' as const, cardId: 'c', at: 0 },
    ];
    expect(pruneStatuses(list, STALE_STATUS_MS - 1)).toBe(list);
    expect(pruneStatuses(list, STALE_STATUS_MS).map((row) => row.nodeId)).toEqual(['m']);
  });
});
