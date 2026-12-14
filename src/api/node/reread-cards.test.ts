import { keepNewer, openCardsAbout } from './reread-cards';

const card = (id: string, data: Record<string, unknown>, at = 1) => ({
  id,
  roomId: 'r',
  seq: at,
  authorKind: 'node' as const,
  authorAccountId: 'me',
  authorNodeId: 'n',
  kind: 'approval',
  body: id,
  data,
  private: true,
  clientId: null,
  createdAt: new Date(2026, 11, 15, 9, at).toISOString(),
});

test('a Needs me change reads again the open cards it is about, wherever they are in the chat', () => {
  const pages = [
    { messages: [card('c1', { type: 'run_decision', status: 'pending', decisionId: 'd1' }, 1), card('c2', { type: 'post', status: 'posted' }, 2), card('c3', { type: 'post', status: 'pending' }, 3)], hasOlder: false },
    undefined,
  ];
  expect(openCardsAbout(pages, new Set(['d1'])).map((row) => row.id)).toEqual(['c1']);
  expect(openCardsAbout(pages, new Set(['c3'])).map((row) => row.id)).toEqual(['c3']);
  expect(openCardsAbout(pages, new Set(['c2'])).map((row) => row.id)).toEqual([]);
  expect(openCardsAbout(pages, 'all').map((row) => row.id)).toEqual(['c3', 'c1']);
});

test('a copy read while the card was open never undoes an answer that arrived meanwhile', () => {
  const answered = card('c1', { type: 'post', status: 'posted' });
  const stale = card('c1', { type: 'post', status: 'pending' });
  expect(keepNewer(answered, stale)).toBe(false);
  expect(keepNewer(stale, answered)).toBe(true);
  expect(keepNewer(undefined, stale)).toBe(true);
});
