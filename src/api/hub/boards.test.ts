import { mockEnsembleTasks, mockLabels } from '@/mocks/pages';

import { customBoardView, ensembleBoardView, ensembleStatusFor, moveNeighbours, movedBoard, newUuid, restoredCard, withoutCard, type Board, type BoardTask } from './boards';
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

test('a task reordered in its own column keeps its status; moved to another, it takes the column’s', () => {
  expect(ensembleStatusFor('in_progress', 'waiting_approval')).toBe('waiting_approval');
  expect(ensembleStatusFor('in_progress', 'blocked')).toBe('blocked');
  expect(ensembleStatusFor('in_progress', 'todo')).toBe('in_progress');
  expect(ensembleStatusFor('done', 'in_progress')).toBe('done');
  expect(ensembleStatusFor('todo', null)).toBe('todo');
});

test('a moved card lands between the neighbours it was dropped between, also when a filter hides cards', () => {
  const view = ensembleBoardView([task('a', 'todo', 1, ['x']), task('h', 'todo', 2), task('b', 'todo', 3, ['x']), task('w', 'waiting_approval', 1)]);
  const [, todo, inProgress] = view.columns;
  const card = inProgress!.cards[0]!;
  // Only the cards labelled x show: dropped between a and b, it goes right after a, before the hidden h.
  const shown = { ...todo!, cards: todo!.cards.filter((each) => each.label === 'x') };
  const moved = movedBoard(view, { card, to: shown, index: 1 });
  expect(moved.columns[1]!.cards.map((each) => each.id)).toEqual(['a', 'w', 'h', 'b']);
  expect(moved.columns[1]!.cards[1]!.status).toBe('todo');
  expect(moved.columns[2]!.cards).toEqual([]);
  // Reordered inside In progress, a waiting task stays waiting.
  const back = movedBoard(moved, { card: moved.columns[1]!.cards[1]!, to: moved.columns[2]!, index: 0 });
  expect(back.columns[2]!.cards[0]!.status).toBe('in_progress');
  const kept = movedBoard(view, { card, to: inProgress!, index: 0 });
  expect(kept.columns[2]!.cards[0]!.status).toBe('waiting_approval');
});

test('a refused move puts back only its own card, between its old neighbours, with its old status', () => {
  const before = ensembleBoardView([task('a', 'todo', 1), task('b', 'todo', 2), task('c', 'todo', 3), task('w', 'waiting_approval', 1)]);
  // w moved to To do after a (refused later); meanwhile c moved to Done (accepted).
  const first = movedBoard(before, { card: before.columns[2]!.cards[0]!, to: before.columns[1]!, index: 1 });
  const second = movedBoard(first, { card: first.columns[1]!.cards.find((card) => card.id === 'c')!, to: first.columns[3]!, index: 0 });
  const undone = restoredCard(second, before, 'w');
  expect(undone.columns.map((column) => column.cards.map((card) => card.id))).toEqual([[], ['a', 'b'], ['w'], ['c']]);
  expect(undone.columns[2]!.cards[0]!.status).toBe('waiting_approval');
  // Its old neighbour gone too: it goes back by the other one, or to the top.
  const lone = ensembleBoardView([task('x', 'todo', 1), task('y', 'todo', 2)]);
  const moved = movedBoard(lone, { card: lone.columns[1]!.cards[1]!, to: lone.columns[3]!, index: 0 });
  const gone = { ...moved, columns: moved.columns.map((column) => ({ ...column, cards: column.cards.filter((card) => card.id !== 'x') })) };
  expect(restoredCard(gone, lone, 'y').columns[1]!.cards.map((card) => card.id)).toEqual(['y']);
});

test('a card dropped on the bin leaves its column, the rest stay in order', () => {
  const view = ensembleBoardView([task('a', 'todo', 1), task('b', 'todo', 2), task('c', 'done', 1)]);
  const after = withoutCard(view, 'a');
  expect(after.columns.find((column) => column.id === 'todo')!.cards.map((card) => card.id)).toEqual(['b']);
  expect(after.columns.find((column) => column.id === 'done')!.cards.map((card) => card.id)).toEqual(['c']);
});

test('new board columns get UUIDs the server accepts', () => {
  const original = globalThis.crypto;
  // Hermes on an older phone has no crypto.randomUUID: the fallback is a v4 UUID too.
  Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
  try {
    const ids = Array.from({ length: 20 }, newUuid);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(new Set(ids).size).toBe(ids.length);
  } finally {
    Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true });
  }
});
