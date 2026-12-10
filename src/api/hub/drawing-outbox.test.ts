import type { StoredElement } from './drawing-merge';
import { clearOutbox, keyValueOutbox, memoryOutbox, memoryStore } from './drawing-outbox';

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
  await outbox.put('https://api.example#u1', 'whiteboard:b:0', [el('a', 1)]);
  expect(await outbox.list('https://api.example#u2', 'whiteboard:b:0')).toEqual([]);
  expect(await outbox.list('https://api.example#u1', 'whiteboard:c:0')).toEqual([]);
  expect(await outbox.list('https://api.example#u1', 'whiteboard:b:0')).toHaveLength(1);
});

test('a stroke writes only its own rows, however many the board holds', async () => {
  const store = memoryStore();
  const written: number[] = [];
  const outbox = keyValueOutbox({ ...store, multiSet: async (pairs) => (written.push(pairs.length), store.multiSet(pairs)) });
  await outbox.put('me', 'k', Array.from({ length: 500 }, (_, i) => el(`s${i}`, 1)));
  await outbox.put('me', 'k', [el('new', 1)]);
  expect(written).toEqual([500, 1]);
  expect(store.size()).toBe(501);
});

test('writes to one board run in order, so none loses another', async () => {
  const outbox = memoryOutbox();
  await Promise.all([outbox.put('me', 'k', [el('a', 1)]), outbox.put('me', 'k', [el('b', 1)]), outbox.put('me', 'k', [el('c', 1)])]);
  expect((await outbox.list('me', 'k')).map((row) => row.id).sort()).toEqual(['a', 'b', 'c']);
});

test('a deliberate sign-out forgets every unsent change, and nothing else on the device', async () => {
  const store = memoryStore();
  await store.multiSet([['ensemble.pages.favourites', '[]']]);
  await keyValueOutbox(store).put('me', 'k', [el('a', 1)]);
  await clearOutbox(store);
  expect(await store.getAllKeys()).toEqual(['ensemble.pages.favourites']);
});
