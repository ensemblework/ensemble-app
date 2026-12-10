import type { StoredElement } from './drawing-merge';
import { keyValueOutbox, memoryOutbox, putRows, settleRows } from './drawing-outbox';

const el = (id: string, version: number, versionNonce = 1): StoredElement => ({ id, type: 'freedraw', version, versionNonce });

test('keeps the newest copy per element, and settles only the exact version sent', async () => {
  const outbox = memoryOutbox();
  await outbox.put('me', 'whiteboard:b:0', [el('a', 2)], 10);
  await outbox.put('me', 'whiteboard:b:0', [el('a', 1)], 20);
  expect((await outbox.list('me', 'whiteboard:b:0')).map((row) => [row.id, row.element.version, row.savedAt])).toEqual([['a', 2, 10]]);
  // An edit made after the send stays.
  await outbox.put('me', 'whiteboard:b:0', [el('a', 3)], 30);
  await outbox.settle('me', 'whiteboard:b:0', [el('a', 2)]);
  expect((await outbox.list('me', 'whiteboard:b:0')).map((row) => row.element.version)).toEqual([3]);
  await outbox.settle('me', 'whiteboard:b:0', [el('a', 3)]);
  expect(await outbox.list('me', 'whiteboard:b:0')).toEqual([]);
});

test('scopes and boards never share entries', async () => {
  const outbox = memoryOutbox();
  await outbox.put('me', 'whiteboard:b:0', [el('a', 1)]);
  expect(await outbox.list('someone', 'whiteboard:b:0')).toEqual([]);
  expect(await outbox.list('me', 'whiteboard:c:0')).toEqual([]);
});

test('writes to one board run in order, so none loses another', async () => {
  const items = new Map<string, string>();
  let reads = 0;
  const outbox = keyValueOutbox({
    getItem: async (key) => {
      reads += 1;
      await new Promise((done) => setTimeout(done, 1));
      return items.get(key) ?? null;
    },
    setItem: async (key, value) => void items.set(key, value),
    removeItem: async (key) => void items.delete(key),
  });
  await Promise.all([outbox.put('me', 'k', [el('a', 1)]), outbox.put('me', 'k', [el('b', 1)]), outbox.put('me', 'k', [el('c', 1)])]);
  expect((await outbox.list('me', 'k')).map((row) => row.id).sort()).toEqual(['a', 'b', 'c']);
  expect(reads).toBeGreaterThan(3);
});

test('the pure row edits leave the rows alone when nothing changes', () => {
  const rows = putRows({}, [el('a', 2)], 1);
  expect(putRows(rows, [el('a', 1)], 2)).toBe(rows);
  expect(settleRows(rows, [el('a', 1)])).toBe(rows);
  expect(settleRows(rows, [el('a', 2)])).toEqual({});
});
