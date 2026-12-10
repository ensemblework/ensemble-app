import { compareIndex, dedupeById, orderElements, wins } from './drawing-merge';

const v = (id: string, version: number, versionNonce: number) => ({ id, version, versionNonce });

test('the higher version wins, then the lower nonce, as on the server', () => {
  expect(wins(v('a', 2, 9), v('a', 1, 1))).toBe(true);
  expect(wins(v('a', 1, 1), v('a', 2, 9))).toBe(false);
  expect(wins(v('a', 3, 1), v('a', 3, 2))).toBe(true);
  expect(wins(v('a', 3, 2), v('a', 3, 1))).toBe(false);
  expect(wins(v('a', 1, 1), undefined)).toBe(true);
});

test('z-order compares index keys byte by byte, never by locale', () => {
  // A locale collation puts a0 before Zz; Excalidraw (and the server's COLLATE "C") put Zz first.
  expect(compareIndex('Zz', 'a0')).toBe(-1);
  expect(compareIndex(null, 'a0')).toBe(1);
  const ordered = orderElements([
    { id: 'c', index: 'a1' },
    { id: 'b', index: 'Zz' },
    { id: 'a', index: 'a1' },
    { id: 'd', index: null },
  ]);
  expect(ordered.map((element) => element.id)).toEqual(['b', 'a', 'c', 'd']);
});

test('one copy per id: the one that wins', () => {
  expect(dedupeById([v('a', 1, 5), v('a', 3, 5), v('b', 1, 1), v('a', 2, 1)])).toEqual([v('a', 3, 5), v('b', 1, 1)]);
});
