import { hrefPath, openDetailPath, stackDepth } from './split-paths';

const tabs = (node?: { routes: { key: string; name: string; params?: object }[] }) => ({
  routes: [{ name: 'today' }, { name: 'node', state: node }],
});

describe('hrefPath', () => {
  it('fills the params of an href object', () => {
    expect(hrefPath({ pathname: '/node/[roomId]', params: { roomId: 'r1' } })).toBe('/node/r1');
    expect(hrefPath({ pathname: '/pages/board/[boardId]', params: { boardId: 'ensemble' } })).toBe('/pages/board/ensemble');
  });

  it('leaves out the query and a trailing index', () => {
    expect(hrefPath('/more/runs?filter=all')).toBe('/more/runs');
    expect(hrefPath('/more/runs/index')).toBe('/more/runs');
    expect(hrefPath({ pathname: '/pages/[pageId]', params: { pageId: 't1', kind: 'task' } })).toBe('/pages/t1');
  });
});

describe('the Stack beside the list', () => {
  it('counts the screens in the tab', () => {
    expect(stackDepth(tabs(), 'node')).toBe(1);
    expect(stackDepth(tabs({ routes: [{ key: 'a', name: 'index' }, { key: 'b', name: '[roomId]', params: { roomId: 'r1' } }] }), 'node')).toBe(2);
  });

  it('reads the open detail, even under a deeper screen', () => {
    expect(openDetailPath(tabs(), 'node')).toBeNull();
    expect(openDetailPath(tabs({ routes: [{ key: 'a', name: 'index' }] }), 'node')).toBeNull();
    const deeper = tabs({
      routes: [
        { key: 'a', name: 'index' },
        { key: 'b', name: '[roomId]', params: { roomId: 'r1', focus: 'm2' } },
        { key: 'c', name: 'node-profile/[nodeId]/index', params: { nodeId: 'n1' } },
      ],
    });
    expect(openDetailPath(deeper, 'node')).toBe('/node/r1');
  });
});
