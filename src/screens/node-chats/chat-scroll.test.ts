import { buildTimeline, draftItems, hasLinks, type NodeInfo } from './timeline';
import { indexOfMessage, JUMP_AFTER, newestFirst, showsJump } from './chat-scroll';
import type { ChatMessage } from '@/api/node/messages-schema';
import type { NodeLiveMessage } from '@/api/node/frames';

const NODE: NodeInfo = { id: 'n1', name: 'Researcher', handle: 'researcher', face: {} };
const nodes = new Map([[NODE.id, NODE]]);

function message(id: string, at: string, fields: Partial<ChatMessage> = {}): ChatMessage {
  return { id, roomId: 'r1', seq: 1, authorKind: 'human', authorAccountId: 'me', authorNodeId: null, kind: 'text', body: id, data: {}, private: false, clientId: null, createdAt: at, ...fields } as ChatMessage;
}

const messages = [
  message('m1', '2026-12-01T09:00:00'),
  message('card', '2026-12-01T09:01:00', { authorKind: 'node', authorNodeId: 'n1', authorAccountId: undefined, kind: 'approval', data: { type: 'tools', status: 'approved' } }),
  message('m2', '2026-12-01T09:01:30', { authorKind: 'node', authorNodeId: 'n1', authorAccountId: undefined }),
];
const draft: NodeLiveMessage = { id: 'd1', roomId: 'r1', nodeId: 'n1', pending: true, text: 'Writing', tools: [] };

test('the inverted list takes the newest first, replies being written before everything', () => {
  const items = newestFirst(buildTimeline(messages, [], nodes, 'me'), draftItems([draft], nodes));
  expect(items.map((item) => item.key)).toEqual(['d1', 'm2', 'm1', 'day-2026-11-1']);
  expect(newestFirst([], [])).toEqual([]);
});

test('a message is found where it is drawn, cards inside the reply that follows them', () => {
  const items = newestFirst(buildTimeline(messages, [], nodes, 'me'), []);
  expect(indexOfMessage(items, 'm1')).toBe(1);
  expect(indexOfMessage(items, 'card')).toBe(0);
  expect(indexOfMessage(items, 'gone')).toBe(-1);
});

test('the jump button shows only well away from the newest message', () => {
  expect(showsJump(0)).toBe(false);
  expect(showsJump(JUMP_AFTER)).toBe(false);
  expect(showsJump(JUMP_AFTER + 1)).toBe(true);
});

test('a reply with links is not read as one element', () => {
  expect(hasLinks('See [the page](https://example.com).')).toBe(true);
  expect(hasLinks('Open https://cleartrip.com now')).toBe(true);
  expect(hasLinks('Fixed in #334.')).toBe(true);
  expect(hasLinks('Plain words, ₹10,338 and 4 Dec.')).toBe(false);
  expect(hasLinks('Track#3 is not an issue')).toBe(false);
});
