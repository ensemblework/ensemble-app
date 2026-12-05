import { mockPageDirectory } from '@/mocks/pages';

import type { DirectoryPage } from './pages';
import { ancestorsOf, buildPageTree, descendantIds, findNode, MAX_PAGE_DEPTH, moveTargets, searchStructure, subtreeLevels, visibleRows } from './pages-tree';

const page = (id: string, title: string, options: Partial<DirectoryPage> = {}): DirectoryPage => ({
  id,
  kind: 'page',
  title,
  parentId: null,
  board: null,
  updatedAt: '2026-12-03T09:00:00.000Z',
  ...options,
});

test('groups board pages under their board, the Ensemble board first, then pages of their own', () => {
  const tree = buildPageTree([
    page('a', 'Zebra notes'),
    page('b', 'Reading list', { board: { id: 'b-1', title: 'Reading' } }),
    page('c', 'Spec', { kind: 'task', board: { id: 'ensemble', title: 'Ensemble board' } }),
    page('d', 'Archive', { board: { id: 'b-2', title: 'Archive' } }),
    page('e', 'apple notes'),
  ]);
  expect(tree.boards.map((group) => group.board.id)).toEqual(['ensemble', 'b-2', 'b-1']);
  expect(tree.independent.map((node) => node.page.title)).toEqual(['apple notes', 'Zebra notes']);
  expect(tree.total).toBe(5);
});

test('nests pages under their parents and counts every page below', () => {
  const tree = buildPageTree([
    page('root', 'Root'),
    page('child', 'Child', { parentId: 'root' }),
    page('grandchild', 'Grandchild', { parentId: 'child' }),
    page('sibling', 'Another child', { parentId: 'root' }),
  ]);
  expect(tree.independent).toHaveLength(1);
  const root = tree.independent[0]!;
  expect(root.count).toBe(3);
  expect(root.children.map((node) => node.page.id)).toEqual(['sibling', 'child']);
  expect(root.children[1]!.count).toBe(1);
  expect(tree.total).toBe(4);
});

test('a page whose parent is missing or loops back sits at the top', () => {
  const tree = buildPageTree([
    page('orphan', 'Orphan', { parentId: 'in-trash' }),
    page('x', 'X', { parentId: 'y' }),
    page('y', 'Y', { parentId: 'x' }),
    page('self', 'Self', { parentId: 'self' }),
  ]);
  expect(tree.independent.map((node) => node.page.id).sort()).toEqual(['orphan', 'self', 'x', 'y']);
  expect(tree.total).toBe(4);
});

test('a nested page stays under its parent even on another board', () => {
  const tree = buildPageTree([
    page('task', 'Task', { kind: 'task', board: { id: 'ensemble', title: 'Ensemble board' } }),
    page('note', 'Note', { parentId: 'task', board: { id: 'b-1', title: 'Reading' } }),
  ]);
  expect(tree.boards).toHaveLength(1);
  expect(tree.boards[0]!.count).toBe(2);
});

test('the mock tree matches the mockup', () => {
  const tree = buildPageTree(mockPageDirectory);
  expect(tree.boards[0]!.board.title).toBe('Ensemble board');
  expect(tree.boards[0]!.nodes.map((node) => [node.page.title, node.count])).toEqual([
    ['Agents tab spec', 0],
    ['Board redesign', 4],
    ['Routines ideas', 0],
  ]);
  expect(tree.independent.map((node) => node.page.title)).toEqual(['Deep Learning Prep', 'Release notes', 'Writing drafts']);
  expect(tree.total).toBe(mockPageDirectory.length);
});

test('rows skip the children of collapsed pages', () => {
  const tree = buildPageTree([page('root', 'Root'), page('child', 'Child', { parentId: 'root' }), page('leaf', 'Leaf', { parentId: 'child' })]);
  expect(visibleRows(tree.independent, new Set()).map((row) => row.node.page.id)).toEqual(['root']);
  expect(visibleRows(tree.independent, new Set(['root'])).map((row) => [row.node.page.id, row.depth])).toEqual([
    ['root', 0],
    ['child', 1],
  ]);
  expect(visibleRows(tree.independent, new Set(['root', 'child'])).map((row) => row.depth)).toEqual([0, 1, 2]);
});

describe('sorting', () => {
  const pages = [
    page('a', 'Beta', { updatedAt: '2026-12-01T09:00:00.000Z', createdAt: '2026-11-01T09:00:00.000Z' } as Partial<DirectoryPage>),
    page('b', 'alpha', { updatedAt: '2026-12-03T09:00:00.000Z', createdAt: '2026-10-01T09:00:00.000Z' } as Partial<DirectoryPage>),
    page('c', 'Gamma', { updatedAt: '2026-12-02T09:00:00.000Z', createdAt: '2026-12-01T09:00:00.000Z' } as Partial<DirectoryPage>),
  ];
  test('by title, case-insensitive', () => {
    expect(buildPageTree(pages, 'title').independent.map((node) => node.page.id)).toEqual(['b', 'a', 'c']);
  });
  test('by last edited, newest first', () => {
    expect(buildPageTree(pages, 'edited').independent.map((node) => node.page.id)).toEqual(['b', 'c', 'a']);
  });
  test('by created, newest first (updatedAt when the directory sends no createdAt)', () => {
    expect(buildPageTree(pages, 'created').independent.map((node) => node.page.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('folders', () => {
  const pages = [
    page('top', 'Top'),
    page('mid', 'Mid', { parentId: 'top' }),
    page('low', 'Low', { parentId: 'mid' }),
    page('other', 'Other'),
    page('task', 'A task', { kind: 'task', board: { id: 'ensemble', title: 'Ensemble board' } }),
  ];

  test('finds a page in the tree with what is inside it', () => {
    const node = findNode(buildPageTree(pages), 'mid');
    expect(node?.children.map((child) => child.page.id)).toEqual(['low']);
    expect(findNode(buildPageTree(pages), 'task')?.page.kind).toBe('task');
    expect(findNode(buildPageTree(pages), 'gone')).toBeNull();
  });

  test('the trail above a page goes from the top down, and stops at a loop', () => {
    expect(ancestorsOf(pages, 'low').map((each) => each.id)).toEqual(['top', 'mid']);
    expect(ancestorsOf(pages, 'top')).toEqual([]);
    expect(ancestorsOf([page('x', 'X', { parentId: 'y' }), page('y', 'Y', { parentId: 'x' })], 'x').map((each) => each.id)).toEqual(['y']);
  });

  test('every page inside, at every depth', () => {
    expect([...descendantIds(pages, 'top')].sort()).toEqual(['low', 'mid']);
    expect(descendantIds(pages, 'low').size).toBe(0);
  });

  test('levels a page takes with what it carries', () => {
    expect(subtreeLevels(pages, 'top')).toBe(3);
    expect(subtreeLevels(pages, 'low')).toBe(1);
  });
});

describe('moving a page', () => {
  test('never into itself, a page inside it, or a task page; where it is now is ticked', () => {
    const pages = [
      page('top', 'Top'),
      page('mid', 'Mid', { parentId: 'top' }),
      page('low', 'Low', { parentId: 'mid' }),
      page('other', 'Other'),
      page('task', 'A task', { kind: 'task', board: { id: 'ensemble', title: 'Ensemble board' } }),
    ];
    const targets = moveTargets(pages, 'mid');
    expect(targets.map((target) => target.page.id)).toEqual(['other', 'top']);
    expect(targets.find((target) => target.page.id === 'top')?.current).toBe(true);
    expect(moveTargets(pages, 'task')).toEqual([]);
  });

  test('not so deep that it would pass four levels with what it carries', () => {
    // a > b > c > d is four levels already.
    const pages = [page('a', 'A'), page('b', 'B', { parentId: 'a' }), page('c', 'C', { parentId: 'b' }), page('d', 'D', { parentId: 'c' }), page('solo', 'Solo'), page('pair', 'Pair'), page('kid', 'Kid', { parentId: 'pair' })];
    expect(MAX_PAGE_DEPTH).toBe(4);
    // A single page fits under a, b or c (ending at level 2, 3 or 4), not under d.
    expect(moveTargets(pages, 'solo').map((target) => [target.page.id, target.depth])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
      ['pair', 0],
      ['kid', 1],
    ]);
    // A page with one inside it takes two levels: under a or b only.
    expect(moveTargets(pages, 'pair').map((target) => target.page.id)).toEqual(['a', 'b', 'solo']);
  });

  test('a page inside a task page (its parent not listed) counts as one level down', () => {
    // in-task sits under a task's page the directory names by row id; x > y hangs under it.
    const pages = [page('in-task', 'In a task', { parentId: 'task-page-row' }), page('x', 'X', { parentId: 'in-task' }), page('y', 'Y', { parentId: 'x' }), page('pair', 'Pair'), page('kid', 'Kid', { parentId: 'pair' })];
    // Pair carries two levels: under in-task (level 1) it would end at 4, under x (level 2) at 5.
    expect(moveTargets(pages, 'pair').map((target) => [target.page.id, target.depth])).toEqual([['in-task', 1]]);
  });
});

test('search finds pages by title, then by text, then boards and projects', () => {
  const pages = [page('n1', 'Launch notes', { updatedAt: '2026-12-02T09:00:00.000Z' }), page('n2', 'Inside', { parentId: 'n1' }), page('n3', 'Groceries')];
  const textHits = [{ ...page('n3', 'Groceries'), snippet: 'launch party snacks' }, page('n1', 'Launch notes')];
  const hits = searchStructure(' launch ', pages, textHits, [{ id: 'b1', title: 'Launch board' }, { id: 'b2', title: 'Reading' }], [
    { id: 'p1', name: 'Website', summary: 'The launch site' },
    { id: 'p2', name: 'Other', summary: '' },
  ]);
  expect(hits.map((hit) => (hit.kind === 'page' ? `page:${hit.page.id}` : `${hit.kind}:${hit.id}`))).toEqual(['page:n1', 'page:n3', 'board:b1', 'project:p1']);
  expect(searchStructure('inside', pages, [], [], [])[0]).toMatchObject({ kind: 'page', trail: 'Launch notes' });
  expect(searchStructure('  ', pages, [], [], [])).toEqual([]);
});
