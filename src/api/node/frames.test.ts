import type { QueryKey } from '@tanstack/react-query';

import { nodeKeys } from './bootstrap';
import { applyNodeStreamEvent, dropDraftsFor, endDrafts, mergeNodeFrame, pruneDrafts, settleDrafts, type NodeLiveMessage } from './frames';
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
