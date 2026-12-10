import { boardLinkTarget } from './board-links';

const hosts = ['app.ensemblework.com', 'api.ensemblework.com'];

test('an Ensemble path as written goes where it names', () => {
  expect(boardLinkTarget('/whiteboard/wb-planning', hosts)).toEqual({ kind: 'whiteboard', id: 'wb-planning' });
  expect(boardLinkTarget('/pages/pg-4f7a1c2e', hosts)).toEqual({ kind: 'record', record: expect.objectContaining({ kind: 'page', id: 'pg-4f7a1c2e' }) });
  expect(boardLinkTarget('/settings?tab=account', hosts)).toEqual({ kind: 'web', path: '/settings?tab=account' });
});

test('a Hub URL is the same record or board', () => {
  expect(boardLinkTarget('https://app.ensemblework.com/whiteboard/b2', hosts)).toEqual({ kind: 'whiteboard', id: 'b2' });
  expect(boardLinkTarget('https://app.ensemblework.com/tasks/tk-9b3e5d71', hosts)).toEqual({ kind: 'record', record: expect.objectContaining({ kind: 'task', id: 'tk-9b3e5d71' }) });
});

test('mail goes to the mail app, other sites to the browser, and nothing else anywhere', () => {
  expect(boardLinkTarget('mailto:sam@example.com', hosts)).toEqual({ kind: 'mail', url: 'mailto:sam@example.com' });
  expect(boardLinkTarget('https://example.com/a', hosts)).toEqual({ kind: 'browser', url: 'https://example.com/a' });
  expect(boardLinkTarget('//evil.example/x', hosts)).toBeNull();
  expect(boardLinkTarget('javascript:alert(1)', hosts)).toBeNull();
  expect(boardLinkTarget('', hosts)).toBeNull();
});
