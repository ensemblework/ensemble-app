import type { NodeLiveMessage, NodeLiveStatus } from '@/api/node/frames';

import { cardsIn, liveItems, WORKING_PHRASES, type NodeInfo, type TimelineItem } from './timeline';

const nodes = new Map<string, NodeInfo>([
  ['n1', { id: 'n1', name: 'SWE-1', handle: 'swe-1', face: {} }],
  ['n2', { id: 'n2', name: 'Docs', handle: 'docs', face: {} }],
]);
const thinking = (nodeId: string): NodeLiveStatus => ({ nodeId, state: 'thinking', cardId: null, at: 0 });
const waiting = (nodeId: string, cardId: string | null = 'card-1'): NodeLiveStatus => ({ nodeId, state: 'waiting', cardId, at: 0 });
const draft = (nodeId: string, extra: Partial<NodeLiveMessage> = {}): NodeLiveMessage => ({ id: `turn:${nodeId}`, roomId: 'r', nodeId, pending: true, text: '', tools: [], ...extra });
const shape = (items: TimelineItem[]) => items.map((item) => (item.type === 'draft' ? `draft${item.waiting ? ' (waiting)' : ''}` : item.type === 'waiting' ? `waiting ${item.cardId}` : item.type));

test('a node thinking shows a working row at once, before its first words', () => {
  expect(shape(liveItems([], [thinking('n1')], nodes))).toEqual(['working']);
  expect(liveItems([], [thinking('n1')], nodes)[0]).toMatchObject({ type: 'working', key: 'working:n1', node: { name: 'SWE-1' } });
});

test('its streaming draft takes over the working row', () => {
  expect(shape(liveItems([draft('n1', { text: 'Looking' })], [thinking('n1')], nodes))).toEqual(['draft']);
  // A draft from before it went idle is not this work: the working row shows too.
  expect(shape(liveItems([draft('n1', { text: 'Earlier', endedAt: 5 })], [thinking('n1')], nodes))).toEqual(['draft', 'working']);
  // Another node's draft does not hide this one's work.
  expect(shape(liveItems([draft('n2', { text: 'Writing' })], [thinking('n1')], nodes))).toEqual(['draft', 'working']);
});

test('waiting on a card says so, and its words so far stay', () => {
  expect(shape(liveItems([], [waiting('n1')], nodes))).toEqual(['waiting card-1']);
  expect(shape(liveItems([draft('n1', { text: 'Checking the tests' })], [waiting('n1')], nodes))).toEqual(['draft (waiting)', 'waiting card-1']);
  // Nothing written yet: the waiting row says it all.
  expect(shape(liveItems([draft('n1')], [waiting('n1')], nodes))).toEqual(['waiting card-1']);
});

test('once its card is answered (here or anywhere) the node is working again', () => {
  const open = (cardId: string) => cardId !== 'card-1';
  expect(shape(liveItems([], [waiting('n1')], nodes, open))).toEqual(['working']);
  expect(shape(liveItems([], [waiting('n1', 'card-2')], nodes, open))).toEqual(['waiting card-2']);
});

test('idle, nothing shows; ended drafts with nothing written go', () => {
  expect(liveItems([], [], nodes)).toEqual([]);
  expect(liveItems([draft('n1', { endedAt: 5 })], [], nodes)).toEqual([]);
});

test('the working phrases, as Ensemble Node’s', () => {
  expect(WORKING_PHRASES).toEqual(['Thinking it through', 'Connecting the dots', 'Working on it', 'Putting it together']);
});

test('cards are found wherever they are drawn', () => {
  const card = { id: 'card-1' } as never;
  const inside = { id: 'card-2' } as never;
  const items = [
    { type: 'approval', key: 'a', message: card, node: null, state: 'pending' },
    { type: 'node', key: 'b', message: { id: 'm' }, node: null, showHeader: true, tail: true, tools: [], cards: [{ message: inside, state: 'pending' }] },
  ] as unknown as TimelineItem[];
  expect([...cardsIn(items).keys()]).toEqual(['card-1', 'card-2']);
});
