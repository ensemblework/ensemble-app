import { appendLocal, mergeLatestPage, oldestSeq, optimisticMessage, prependOlder, removeLocal, setLocalState, upsertMessage, type MessagePage } from './messages-cache';
import type { NodeMessage } from './messages-schema';

const message = (seq: number, extra: Partial<NodeMessage> = {}): NodeMessage => ({
  id: `m${seq}`,
  roomId: 'r',
  seq,
  authorKind: 'node',
  authorAccountId: 'me',
  authorNodeId: 'n',
  kind: 'text',
  body: `message ${seq}`,
  data: {},
  private: false,
  clientId: null,
  createdAt: new Date(2026, 10, 30, 12, seq).toISOString(),
  ...extra,
});

const seqs = (page: MessagePage | undefined) => page?.messages.map((row) => (row.local ? `local:${row.clientId}` : row.seq));

test('an event cannot invent a thread that was never loaded', () => {
  expect(upsertMessage(undefined, message(1))).toBeUndefined();
});

test('upsert inserts in order, replaces by id, and keeps local messages last', () => {
  let page: MessagePage | undefined = { messages: [message(1), message(3)], hasOlder: false };
  page = appendLocal(page, optimisticMessage('r', 'me', { body: 'hi', clientId: 'c1' }));
  page = upsertMessage(page, message(2));
  expect(seqs(page)).toEqual([1, 2, 3, 'local:c1']);
  page = upsertMessage(page, message(2, { body: 'edited' }));
  expect(page?.messages.find((row) => row.id === 'm2')?.body).toBe('edited');
  expect(page?.messages).toHaveLength(4);
});

test('the server copy of a sent message replaces its local copy by clientId', () => {
  let page: MessagePage | undefined = { messages: [message(1)], hasOlder: false };
  page = appendLocal(page, optimisticMessage('r', 'me', { body: 'hi', clientId: 'c1' }));
  page = upsertMessage(page, message(2, { authorKind: 'human', authorNodeId: null, clientId: 'c1', body: 'hi' }));
  expect(seqs(page)).toEqual([1, 2]);
  // The live event and the response may both arrive: the second is a replace, not a copy.
  page = upsertMessage(page, message(2, { authorKind: 'human', authorNodeId: null, clientId: 'c1', body: 'hi' }));
  expect(seqs(page)).toEqual([1, 2]);
});

test('a failed send stays with its reason, and Retry can drop it', () => {
  let page: MessagePage | undefined = appendLocal(undefined, optimisticMessage('r', 'me', { body: 'hi', clientId: 'c1' }));
  page = setLocalState(page, 'c1', { sending: false, failed: 'Not sent' });
  expect(page?.messages[0]).toMatchObject({ local: true, sending: false, failed: 'Not sent', body: 'hi' });
  expect(removeLocal(page, 'c1')?.messages).toEqual([]);
});

test('a refetch keeps older pages when it reaches them, and messages still being sent', () => {
  const cached: MessagePage = { messages: [message(1), message(2), message(3), message(4)], hasOlder: true };
  const withLocal = appendLocal(cached, optimisticMessage('r', 'me', { body: 'hi', clientId: 'c9' }));
  const merged = mergeLatestPage(withLocal, [message(3), message(4), message(5)], 3);
  expect(seqs(merged)).toEqual([1, 2, 3, 4, 5, 'local:c9']);
  expect(merged.hasOlder).toBe(true);
});

test('a refetch that may have skipped messages drops the older ones (loaded again on scroll)', () => {
  const cached: MessagePage = { messages: [message(1), message(2)], hasOlder: false };
  const merged = mergeLatestPage(cached, [message(10), message(11), message(12)], 3);
  expect(seqs(merged)).toEqual([10, 11, 12]);
  expect(merged.hasOlder).toBe(true);
});

test('a short page is the whole conversation', () => {
  expect(mergeLatestPage(undefined, [message(1)], 3)).toEqual({ messages: [message(1)], hasOlder: false });
  const echoed = mergeLatestPage(appendLocal(undefined, optimisticMessage('r', 'me', { body: 'hi', clientId: 'c1' })), [message(1, { clientId: 'c1' })], 3);
  expect(seqs(echoed)).toEqual([1]);
});

test('older pages go in front without repeats', () => {
  const cached: MessagePage = { messages: [message(5), message(6)], hasOlder: true };
  expect(oldestSeq(cached)).toBe(5);
  const page = prependOlder(cached, [message(3), message(4), message(5)], 3);
  expect(seqs(page)).toEqual([3, 4, 5, 6]);
  expect(page.hasOlder).toBe(true);
  expect(prependOlder(page, [message(2)], 3).hasOlder).toBe(false);
});

test('an optimistic message carries the reply and the files it is sent with', () => {
  const local = optimisticMessage('r', 'me', { body: 'yes', clientId: 'c1', replyTo: { id: 'm1', handle: 'researcher', excerpt: 'Which next?', authorKind: 'node' }, files: [{ id: 'f1', name: 'a.pdf', kind: 'pdf', size: 10 }] });
  expect(local).toMatchObject({ id: 'local-c1', authorKind: 'human', sending: true, data: { replyTo: { id: 'm1' }, files: [{ id: 'f1' }] } });
});

test('a refetch keeps messages that arrived while it was on its way', () => {
  // The page was asked for at seq 4; a live reply (5) and my sent message (6) landed before it answered.
  const cached: MessagePage = { messages: [message(3), message(4), message(5), message(6, { clientId: 'c1', authorKind: 'human', authorNodeId: null })], hasOlder: false };
  const merged = mergeLatestPage(cached, [message(3), message(4)], 3);
  expect(seqs(merged)).toEqual([3, 4, 5, 6]);
});

test('a change to a message older than the loaded pages is left out, so paging stays whole', () => {
  const page: MessagePage = { messages: [message(50), message(51)], hasOlder: true };
  expect(upsertMessage(page, message(12, { body: 'reaction added' }))).toBe(page);
  expect(oldestSeq(upsertMessage(page, message(52)))).toBe(50);
  // With nothing older on the server, every message belongs.
  expect(seqs(upsertMessage({ ...page, hasOlder: false }, message(12)))).toEqual([12, 50, 51]);
});
