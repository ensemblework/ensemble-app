import { openDetailGoes } from './links';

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
