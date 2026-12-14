import type { NodeLiveMessage, NodeLiveStatus } from '@/api/node/frames';

import { activityText, cardsIn, liveItems, mentionedHandles, replyExpectedFrom, type NodeInfo, type TimelineItem } from './timeline';

const nodes = new Map<string, NodeInfo>([
  ['n1', { id: 'n1', name: 'SWE-1', handle: 'swe-1', face: {} }],
  ['n2', { id: 'n2', name: 'Docs', handle: 'docs', face: {} }],
]);
const thinking = (nodeId: string, extra: Partial<NodeLiveStatus> = {}): NodeLiveStatus => ({ nodeId, state: 'thinking', cardId: null, at: 0, ...extra });
const waiting = (nodeId: string, cardId: string | null = 'card-1'): NodeLiveStatus => ({ nodeId, state: 'waiting', cardId, at: 0 });
const draft = (nodeId: string, extra: Partial<NodeLiveMessage> = {}): NodeLiveMessage => ({ id: `turn:${nodeId}`, roomId: 'r', nodeId, pending: true, text: '', tools: [], ...extra });
const shape = (items: TimelineItem[]) => items.map((item) => (item.type === 'draft' ? `draft${item.waiting ? ' (waiting)' : ''}` : item.type === 'activity' ? `${item.waiting ? `waiting ${item.cardId}` : item.text}` : item.type));

test('a node thinking (from Send, or the server) shows its activity line at once, with when it began', () => {
  expect(shape(liveItems([], [thinking('n1')], nodes))).toEqual(['Thinking…']);
  expect(liveItems([], [thinking('n1', { since: 5, pending: 'c1' })], nodes)[0]).toMatchObject({ type: 'activity', key: 'activity:n1', since: 5, node: { name: 'SWE-1' } });
});

test('its first words take over: the bubble streams and the line leaves; until then the line says what it does', () => {
  expect(shape(liveItems([draft('n1', { text: 'Looking' })], [thinking('n1')], nodes))).toEqual(['draft']);
  const reading = draft('n1', { tools: [{ id: 't', name: 'Read', state: 'running', summary: 'src/auth.ts' }] });
  expect(shape(liveItems([reading], [thinking('n1')], nodes))).toEqual(['draft', 'Reading auth.ts…']);
  // A draft from before it went idle is not this work: the line shows too.
  expect(shape(liveItems([draft('n1', { text: 'Earlier', endedAt: 5 })], [thinking('n1')], nodes))).toEqual(['draft', 'Thinking…']);
  // Another node's words do not hide this one's work.
  expect(shape(liveItems([draft('n2', { text: 'Writing' })], [thinking('n1')], nodes))).toEqual(['draft', 'Thinking…']);
});

test('the line says what a node does in plain words', () => {
  expect(activityText(undefined)).toBe('Thinking…');
  expect(activityText({ tools: [{ id: 'a', name: 'Bash', state: 'running' }], status: undefined })).toBe('Running a command…');
  expect(activityText({ tools: [{ id: 'a', name: 'Search papers', state: 'ok' }], status: 'Checking the sources' })).toBe('Checking the sources…');
});

test('waiting on a card says so, and its words so far stay', () => {
  expect(shape(liveItems([], [waiting('n1')], nodes))).toEqual(['waiting card-1']);
  expect(shape(liveItems([draft('n1', { text: 'Checking the tests' })], [waiting('n1')], nodes))).toEqual(['draft (waiting)', 'waiting card-1']);
  expect(shape(liveItems([draft('n1')], [waiting('n1')], nodes))).toEqual(['waiting card-1']);
});

test('once its card is answered (here or anywhere) the node is working again', () => {
  const open = (cardId: string) => cardId !== 'card-1';
  expect(shape(liveItems([], [waiting('n1')], nodes, open))).toEqual(['Thinking…']);
  expect(shape(liveItems([], [waiting('n1', 'card-2')], nodes, open))).toEqual(['waiting card-2']);
});

test('idle, nothing shows; ended drafts with nothing written go', () => {
  expect(liveItems([], [], nodes)).toEqual([]);
  expect(liveItems([draft('n1', { endedAt: 5 })], [], nodes)).toEqual([]);
});

test('who answers what I send: a direct chat\'s node, a crew\'s named node or its lead, nobody for stop', () => {
  const member = (id: string, handle: string, extra: object = {}) => ({ id: `m-${id}`, kind: 'node' as const, handle, node: { id, slug: handle, name: handle, avatar: {}, status: 'active' }, ...extra });
  const dm = { kind: 'dm' as const, leadNodeIds: [], members: [member('n1', 'swe-1')] };
  expect(replyExpectedFrom(dm, 'hello')).toBe('n1');
  expect(replyExpectedFrom(dm, 'stop')).toBeNull();
  const crew = { kind: 'crew' as const, leadNodeIds: ['n6'], members: [member('n6', 'techlead', { lead: true }), member('n8', 'docs')] };
  expect(replyExpectedFrom(crew, 'plan the release')).toBe('n6');
  expect(replyExpectedFrom(crew, '@docs update the README')).toBe('n8');
  const paused = { ...crew, members: [member('n6', 'techlead', { lead: true, node: { id: 'n6', slug: 'techlead', name: 'TechLead', avatar: {}, status: 'paused' } })] };
  expect(replyExpectedFrom(paused, 'plan it')).toBeNull();
  expect(replyExpectedFrom(paused, '@techlead plan it')).toBe('n6');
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

test('the stream down: every node at work says it is reconnecting, mid-reply and waiting too', () => {
  const items = liveItems([draft('n1', { text: 'Half a reply' })], [thinking('n1'), waiting('n2')], nodes, () => true, true);
  expect(items.filter((item) => item.type === 'activity').map((item) => item.type === 'activity' && [item.nodeId, item.text, item.reconnecting])).toEqual([
    ['n1', 'Reconnecting…', true],
    ['n2', 'Reconnecting…', true],
  ]);
});

describe('who answers: the router\'s rules (hub-api node/router.ts)', () => {
  const node = (id: string, handle: string, extra: { lead?: boolean; status?: string; role?: string } = {}) => ({
    id: `m-${id}`,
    kind: 'node' as const,
    handle,
    ...(extra.lead ? { lead: true } : {}),
    node: { id, slug: handle, name: handle, avatar: {}, status: extra.status ?? 'active', role: extra.role ?? null },
  });
  const person = (handle: string) => ({ id: `p-${handle}`, kind: 'person' as const, handle });
  const crew = { kind: 'crew' as const, leadNodeIds: ['lead'], members: [person('akash'), person('maya'), node('lead', 'techlead', { lead: true }), node('docs', 'docs'), node('qa', 'tester')] };

  test('mentions as the API reads them: not in code, not an e-mail, trailing marks dropped', () => {
    expect(mentionedHandles('@docs and @Tester_ look, not `@qa` or me@example.com')).toEqual(['docs', 'tester']);
    expect(mentionedHandles('```\n@docs\n```\n(@techlead)')).toEqual(['techlead']);
  });

  test('a crew: the one node named, else its lead; several named is the lead; only people named is nobody', () => {
    expect(replyExpectedFrom(crew, '@docs update the README')).toBe('docs');
    expect(replyExpectedFrom(crew, '@docs and @tester look at this')).toBe('lead');
    expect(replyExpectedFrom(crew, 'plan the release')).toBe('lead');
    expect(replyExpectedFrom(crew, '@maya can you check?')).toBeNull();
    expect(replyExpectedFrom(crew, 'run `@docs` as a command')).toBe('lead');
    expect(replyExpectedFrom(crew, '@everyone status?')).toBe('lead');
  });

  test('a paused lead gives way to the manager, else the first active node', () => {
    const paused = { ...crew, members: [node('lead', 'techlead', { lead: true, status: 'paused' }), node('docs', 'docs'), node('pm', 'pm', { role: 'manager' })] };
    expect(replyExpectedFrom(paused, 'plan it')).toBe('pm');
    expect(replyExpectedFrom({ ...paused, members: paused.members.slice(0, 2) }, 'plan it')).toBe('docs');
  });

  test('a direct chat: its node, unless I name a person', () => {
    const dm = { kind: 'dm' as const, leadNodeIds: [], members: [person('akash'), node('n1', 'swe-1', { status: 'paused' })] };
    expect(replyExpectedFrom(dm, 'hello')).toBe('n1');
    expect(replyExpectedFrom(dm, '@akash note to self')).toBeNull();
    expect(replyExpectedFrom(dm, 'stop all')).toBeNull();
  });
});
