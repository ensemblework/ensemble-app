import { mockEnsembleTasks, mockLabels } from '@/mocks/pages';

import { customBoardView, ensembleBoardView, moveNeighbours, type Board, type BoardTask } from './boards';
import { labelColor, labelTone } from './labels';

const task = (id: string, status: string, boardOrder: number, labels: string[] = []): BoardTask => ({
  id,
  title: id,
  status,
  boardOrder,
  labels,
  owner: 'me',
  priority: 'p1',
  due: null,
  updatedAt: '2026-12-03T09:00:00.000Z',
});

test('the Ensemble board has four columns; waiting and blocked tasks are in progress; dropped tasks are not shown', () => {
  const view = ensembleBoardView([
    task('b', 'todo', 2),
    task('a', 'todo', 1),
    task('w', 'waiting_approval', 1),
    task('x', 'blocked', 3),
    task('i', 'in_progress', 2),
    task('gone', 'dropped', 1),
  ]);
  expect(view.columns.map((column) => [column.name, column.cards.map((card) => card.id)])).toEqual([
    ['Proposed', []],
    ['To do', ['a', 'b']],
    ['In progress', ['w', 'i', 'x']],
    ['Done', []],
  ]);
});

test('a card shows exactly one tag', () => {
  const [card] = ensembleBoardView([task('a', 'todo', 1, ['mobile', 'board'])]).columns[1]!.cards;
  expect(card!.label).toBe('mobile');
});

test('the mock board has the mockup counts', () => {
  expect(ensembleBoardView(mockEnsembleTasks).columns.map((column) => column.cards.length)).toEqual([9, 12, 7, 3]);
});

test('custom boards keep their columns and order', () => {
  const board: Board = { id: 'b', title: 'Reading', revision: 1, pageCount: 2, updatedAt: '', columns: [{ id: 'c1', name: 'Next', color: 'gray' }, { id: 'c2', name: 'Done', color: 'green' }] };
  const view = customBoardView(board, [
    { id: 'p2', kind: 'page', title: '', columnId: 'c1', boardOrder: 2, labels: ['book'], updatedAt: '' },
    { id: 'p1', kind: 'task', title: 'Task page', columnId: 'c1', boardOrder: 1, updatedAt: '' },
    { id: 'p3', kind: 'page', title: 'Off the board', columnId: null, boardOrder: 0, updatedAt: '' },
  ]);
  expect(view.columns[0]!.cards.map((card) => [card.id, card.title, card.label])).toEqual([
    ['p1', 'Task page', null],
    ['p2', 'Untitled', 'book'],
  ]);
  expect(view.columns[1]!.cards).toEqual([]);
});

test('a moved card lands between its new neighbours, at the bottom by default', () => {
  const column = ensembleBoardView([task('a', 'todo', 1), task('b', 'todo', 2), task('c', 'todo', 3)]).columns[1]!;
  expect(moveNeighbours(column, 'x')).toEqual({ beforeId: 'c', afterId: null });
  expect(moveNeighbours(column, 'x', 0)).toEqual({ beforeId: null, afterId: 'a' });
  expect(moveNeighbours(column, 'x', 1)).toEqual({ beforeId: 'a', afterId: 'b' });
  // Within its own column the card itself is not a neighbour.
  expect(moveNeighbours(column, 'a', 2)).toEqual({ beforeId: 'c', afterId: null });
  expect(moveNeighbours({ ...column, cards: [] }, 'x')).toEqual({ beforeId: null, afterId: null });
});

test('labels take their board colour, or the colour their name gives them', () => {
  expect(labelColor('Mobile', mockLabels)).toBe('purple');
  expect(labelColor('unknown', mockLabels)).toBe(labelTone('unknown'));
  expect(labelTone('Mobile')).toBe(labelTone('mobile'));
});
