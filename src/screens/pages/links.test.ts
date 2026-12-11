import { openDetailGoes, pageHref, pageTargetOf } from './links';

describe('pageHref and pageTargetOf', () => {
  it('links a page, a task\'s page and a project\'s page, and the route reads each back', () => {
    expect(pageHref({ kind: 'page', id: 'p-1' })).toEqual({ pathname: '/pages/[pageId]', params: { pageId: 'p-1' } });
    expect(pageHref({ kind: 'task', id: 't-1' })).toEqual({ pathname: '/pages/[pageId]', params: { pageId: 't-1', kind: 'task' } });
    expect(pageHref({ kind: 'project', id: 'pr-1' })).toEqual({ pathname: '/pages/[pageId]', params: { pageId: 'pr-1', kind: 'project' } });
    expect(pageTargetOf('p-1')).toEqual({ kind: 'page', id: 'p-1' });
    expect(pageTargetOf('t-1', 'task')).toEqual({ kind: 'task', id: 't-1' });
    expect(pageTargetOf('pr-1', 'project')).toEqual({ kind: 'project', id: 'pr-1' });
    // A meeting's notes, the same way.
    expect(pageHref({ kind: 'meeting', id: 'm-1' })).toEqual({ pathname: '/pages/[pageId]', params: { pageId: 'm-1', kind: 'meeting' } });
    expect(pageTargetOf('m-1', 'meeting')).toEqual({ kind: 'meeting', id: 'm-1' });
  });

  it('opens anything else as a page', () => {
    expect(pageTargetOf('x-1', 'board')).toEqual({ kind: 'page', id: 'x-1' });
  });
});

const parents: Record<string, string | null> = { child: 'parent', parent: 'top', top: null, loop: 'loop' };
const parentOf = (id: string) => parents[id];

describe('openDetailGoes', () => {
  it('is true for the open page, board or project itself', () => {
    expect(openDetailGoes('/pages/top', 'top', parentOf)).toBe(true);
    expect(openDetailGoes('/pages/board/b1', 'b1', parentOf)).toBe(true);
    expect(openDetailGoes('/pages/project/p1', 'p1', parentOf)).toBe(true);
  });

  it('is true for a page the open page sits inside', () => {
    expect(openDetailGoes('/pages/child', 'top', parentOf)).toBe(true);
  });

  it('is false for anything else, or with nothing open', () => {
    expect(openDetailGoes('/pages/top', 'child', parentOf)).toBe(false);
    expect(openDetailGoes(null, 'top', parentOf)).toBe(false);
    expect(openDetailGoes('/pages/loop', 'other', parentOf)).toBe(false);
  });
});
