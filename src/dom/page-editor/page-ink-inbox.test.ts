import { PageInkInbox } from './page-ink-inbox';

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
