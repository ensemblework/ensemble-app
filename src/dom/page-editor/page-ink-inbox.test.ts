import { PageInkInbox, PageInkParts } from './page-ink-inbox';

const stroke = (id: string, version = 1) => ({ id, type: 'freedraw', version, versionNonce: 1 }) as never;

test('what native sends before the ink mounts is kept for it to start from', () => {
  const inbox = new PageInkInbox();
  expect(inbox.current()).toBeNull();
  // Copies from elsewhere before the page's ink came are not the page: still nothing to start from.
  inbox.apply([stroke('early')]);
  expect(inbox.current()).toBeNull();
  inbox.reset([stroke('a'), stroke('b')]);
  inbox.apply([stroke('a', 2), stroke('c')]);
  inbox.drop(['b']);
  expect(inbox.current()?.map((element: { id: string; version: number }) => [element.id, element.version])).toEqual([
    ['a', 2],
    ['c', 1],
  ]);
});

test('the inbox is emptied once the ink took it', () => {
  const inbox = new PageInkInbox();
  inbox.reset([stroke('a')]);
  inbox.clear();
  expect(inbox.current()).toBeNull();
});

test('a whole send in parts gives the page once every part of the newest send came', () => {
  const parts = new PageInkParts();
  const ids = (result: ReturnType<PageInkParts['add']>) => result && { generation: result.generation, ids: result.elements.map((element: { id: string }) => element.id) };
  // Parts may arrive in any order; the page is put together in part order.
  expect(parts.add({ generation: 1, part: 1, parts: 2, elements: [stroke('c')] })).toBeNull();
  expect(ids(parts.add({ generation: 1, part: 0, parts: 2, elements: [stroke('a'), stroke('b')] }))).toEqual({ generation: 1, ids: ['a', 'b', 'c'] });
  // A newer send overtakes an older one: the older's late part is dropped.
  expect(parts.add({ generation: 3, part: 0, parts: 2, elements: [stroke('x')] })).toBeNull();
  expect(parts.add({ generation: 2, part: 1, parts: 2, elements: [stroke('old')] })).toBeNull();
  expect(ids(parts.add({ generation: 3, part: 1, parts: 2, elements: [stroke('y')] }))).toEqual({ generation: 3, ids: ['x', 'y'] });
  // The same send again (native heard no answer) is put together again, and an empty page is one part.
  expect(ids(parts.add({ generation: 3, part: 0, parts: 1, elements: [] }))).toEqual({ generation: 3, ids: [] });
});
