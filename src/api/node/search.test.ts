import type { NodeMessage } from './messages-schema';
import { excerpt, filterMockResults, highlight, searchRows, searchWords, type SearchResult } from './search';

const hit = (body: string, authorKind: NodeMessage['authorKind'], roomTitle = 'Researcher'): SearchResult => ({
  message: { id: body.slice(0, 8), roomId: 'r', seq: 1, authorKind, authorAccountId: 'me', authorNodeId: authorKind === 'node' ? 'n' : null, kind: 'text', body, data: {}, private: false, clientId: null, createdAt: '2026-11-30T15:49:00.000Z' },
  room: { id: 'r', title: roomTitle, kind: 'dm' },
});

test('search words are split as the server splits them', () => {
  expect(searchWords('  knowledge   base papers ')).toEqual(['knowledge', 'base', 'papers']);
  expect(searchWords('a b c d e f g h')).toHaveLength(6);
});

test('matches are marked case-insensitively, without regex surprises', () => {
  expect(highlight('The Papers and papers', ['papers'])).toEqual([
    { text: 'The ', match: false },
    { text: 'Papers', match: true },
    { text: ' and ', match: false },
    { text: 'papers', match: true },
  ]);
  expect(highlight('cost (est.) $5', ['(est.)'])).toEqual([
    { text: 'cost ', match: false },
    { text: '(est.)', match: true },
    { text: ' $5', match: false },
  ]);
});

test('a long message is cut around its first match', () => {
  const body = `${'word '.repeat(60)}the papers related to the knowledge base usage ${'tail '.repeat(40)}`;
  const cut = excerpt(body, ['papers'], 40);
  expect(cut.startsWith('…')).toBe(true);
  expect(cut.endsWith('…')).toBe(true);
  expect(cut).toContain('papers');
  expect(excerpt('short text', ['papers'])).toBe('short text');
});

test('People and Nodes keep what people or nodes wrote', () => {
  const results = [hit('the papers please', 'human'), hit('I saved the papers', 'node'), hit('nothing here', 'node')];
  expect(filterMockResults(results, 'papers', 'all')).toHaveLength(2);
  expect(filterMockResults(results, 'papers', 'people').map((row) => row.message.authorKind)).toEqual(['human']);
  expect(filterMockResults(results, 'papers', 'nodes').map((row) => row.message.authorKind)).toEqual(['node']);
});

test('rows name the conversation and mark the words', () => {
  const [row] = searchRows([hit('Capturing price screenshots for the papers now.', 'node', 'browse-amazon')], 'papers');
  expect(row).toMatchObject({ roomId: 'r', title: 'browse-amazon' });
  expect(row!.segments.filter((part) => part.match).map((part) => part.text)).toEqual(['papers']);
});

test('hits in rooms the phone does not show are left out', () => {
  const room = hit('the papers', 'human');
  const shared = { ...hit('the papers again', 'human'), room: { id: 'x', title: 'Design review', kind: 'room' } };
  const task = { ...hit('papers for a helper', 'node'), room: { id: 'y', title: 'Helper', kind: 'task' } };
  expect(searchRows([room, shared, task], 'papers').map((row) => row.title)).toEqual(['Researcher']);
});
