import { nodeCardAnswers, nodeCardAsk, nodeCardUrl, type NodeCard } from './decisions-node';

const card = (data: Record<string, unknown>, extra: Partial<NodeCard> = {}): NodeCard => ({
  id: 'card-1',
  roomId: 'room-1',
  kind: 'approval',
  body: 'Hold a seat',
  createdAt: '2026-12-07T10:00:00.000Z',
  data,
  node: { id: 'n1', slug: 'flight-booking', name: 'Flight-booking' },
  room: { id: 'room-1', title: 'Trips', kind: 'crew' },
  url: 'https://node.example.com/r/room-1#m-card-1',
  ...extra,
});

test('two-answer cards are answered in Needs me, in the chat’s words', () => {
  expect(nodeCardAnswers(card({ type: 'tools', status: 'pending' }))).toEqual({ approve: 'Allow', discard: "Don't allow" });
  expect(nodeCardAnswers(card({ type: 'session', action: 'delete', status: 'pending' }))).toEqual({ approve: 'Delete session', discard: 'Keep session' });
  // A row may leave out its status: the list holds only waiting cards.
  expect(nodeCardAnswers(card({ type: 'crew_add' }))).toEqual({ approve: 'Approve', discard: 'Not now' });
});

test('the rest open the chat', () => {
  for (const type of ['secret', 'login', 'sudo', 'media_preview', 'peer_request', 'device_code']) expect(nodeCardAnswers(card({ type, status: 'pending' }))).toBeNull();
  expect(nodeCardAnswers(card({ type: 'post', request: { to: { handle: 'sam' } }, status: 'pending' }))).toBeNull();
});

test('what a card asks for, after its node', () => {
  expect(nodeCardAsk(card({ type: 'tools' }))).toBe('Wants to use its tools for you');
  expect(nodeCardAsk(card({ type: 'post' }))).toBe('Wants to post in Trips for you');
  expect(nodeCardAsk(card({ type: 'post', request: { to: { handle: 'sam' } } }))).toBe('Drafted a request to @sam for you to send');
  expect(nodeCardAsk(card({ type: 'secret', name: 'STRIPE_KEY' }))).toBe('Needs a secret: STRIPE_KEY');
  expect(nodeCardAsk(card({ type: 'crew_add', nodeSlug: 'docs', crewTitle: 'Trips' }))).toBe('Wants to add @docs to Trips');
  expect(nodeCardAsk(card({ type: 'media_preview', evidence: [1, 2] }))).toBe('Has 2 captures for you to check first');
  expect(nodeCardAsk(card({ type: 'login', purpose: 'human_check' }))).toBe('Needs you to pass a human check on your computer');
  expect(nodeCardAsk(card({ type: 'something-new' }))).toBe('Wants to act for you');
});

test('the card on the web', () => {
  expect(nodeCardUrl({ id: 'card-1', roomId: 'room-1' }, 'https://node.example.com/')).toBe('https://node.example.com/r/room-1#m-card-1');
  expect(nodeCardUrl({ id: 'card-1', roomId: 'room-1' }, null)).toBeNull();
});
