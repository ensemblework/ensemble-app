import { mockPageDirectory } from '@/mocks/pages';

import type { DirectoryPage } from './pages';
import { buildPageTree, visibleRows } from './pages-tree';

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
