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

test('a whole send in parts gives the page once every part of the newest send came, fresh once per ask', () => {
  const parts = new PageInkParts();
  const shown = (result: ReturnType<PageInkParts['add']>) => result && { generation: result.generation, fresh: result.fresh, ids: result.elements.map((element: { id: string }) => element.id) };
  // Parts may arrive in any order; the page is put together in part order, and the first of an ask starts the ink.
  expect(parts.add({ ask: 1, generation: 1, part: 1, parts: 2, elements: [stroke('c')] })).toBeNull();
  expect(shown(parts.add({ ask: 1, generation: 1, part: 0, parts: 2, elements: [stroke('a'), stroke('b')] }))).toEqual({ generation: 1, fresh: true, ids: ['a', 'b', 'c'] });
  // Native's resend of the same ask crossing a slow answer: acknowledged, and the ink is not started again.
  expect(shown(parts.add({ ask: 1, generation: 2, part: 0, parts: 1, elements: [stroke('a')] }))).toEqual({ generation: 2, fresh: false, ids: ['a'] });
  // A new ask (the page read again) starts the ink again; a newer send overtakes an older one, whose late part is dropped.
  expect(parts.add({ ask: 3, generation: 4, part: 0, parts: 2, elements: [stroke('x')] })).toBeNull();
  expect(parts.add({ ask: 3, generation: 3, part: 1, parts: 2, elements: [stroke('old')] })).toBeNull();
  expect(shown(parts.add({ ask: 3, generation: 4, part: 1, parts: 2, elements: [stroke('y')] }))).toEqual({ generation: 4, fresh: true, ids: ['x', 'y'] });
  // An empty page is one part.
  expect(shown(parts.add({ ask: 5, generation: 5, part: 0, parts: 1, elements: [] }))).toEqual({ generation: 5, fresh: true, ids: [] });
});
