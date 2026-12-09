import type { BoardCard, BoardColumnView } from '@/api/hub/boards';

import { binTop, boardColumnWidth, columnsInView, heldColumn, columnAt, columnItems, dropIndex, edgeSpeed, hitCard, overBin, placeOf, sideOf, springStep, stackColumn, tabScrollTarget, tiltFor, TILT_CAP, type ColumnItem } from './board-drag';

const card = (id: string): BoardCard => ({ id, kind: 'task', title: id, label: null, status: 'todo', owner: null, assignee: null, due: null, updatedAt: '' });
const column = (id: string, ids: string[]): BoardColumnView => ({ id, name: id, color: null, cards: ids.map(card) });

// Three 100 pt cards, 10 pt apart.
const boxes = { a: { y: 0, h: 100 }, b: { y: 110, h: 100 }, c: { y: 220, h: 100 } };

test('a held card goes after every card whose middle it has passed', () => {
  const others = [boxes.a, boxes.b, boxes.c];
  expect(dropIndex(others, -40)).toBe(0);
  expect(dropIndex(others, 49)).toBe(0);
  expect(dropIndex(others, 51)).toBe(1);
  expect(dropIndex(others, 161)).toBe(2);
  expect(dropIndex(others, 900)).toBe(3);
  expect(dropIndex([], 120)).toBe(0);
});

test('cards stack from their heights; the held card folds away and the gap takes its height', () => {
  const ids = ['a', 'b', 'c'];
  const heights = { a: 100, b: 100, c: 100 };
  expect(stackColumn(ids, heights, null, null, 0, 0, 10)).toEqual({ others: [{ id: 'a', ...boxes.a }, { id: 'b', ...boxes.b }, { id: 'c', ...boxes.c }], gapY: -1 });
  // a is held and its gap is still where it was: nothing moves.
  expect(stackColumn(ids, heights, 'a', 0, 100, 0, 10)).toEqual({ others: [{ id: 'b', ...boxes.b }, { id: 'c', ...boxes.c }], gapY: 0 });
  // The gap moved below c: b and c move up into a's place.
  expect(stackColumn(ids, heights, 'a', 2, 100, 0, 10)).toEqual({ others: [{ id: 'b', y: 0, h: 100 }, { id: 'c', y: 110, h: 100 }], gapY: 220 });
  // A taller card held over this column pushes the cards after the gap down by its height.
  expect(stackColumn(ids, heights, 'x', 1, 150, 2, 10).others.map((card) => card.y)).toEqual([2, 272, 382]);
  expect(stackColumn([], {}, 'x', 0, 150, 2, 10).gapY).toBe(2);
});

test('the card under a finger, and none in the gaps', () => {
  const { others } = stackColumn(['a', 'b', 'c'], { a: 100, b: 100, c: 100 }, null, null, 0, 0, 10);
  expect(hitCard(others, 50)?.id).toBe('a');
  expect(hitCard(others, 215)).toBe(null);
  expect(hitCard(others, 300)?.id).toBe('c');
  expect(hitCard(others, 400)).toBe(null);
});

test('moving down past a card and back needs crossing it again, so the gap never flickers', () => {
  const ids = ['a', 'b', 'c'];
  const heights = { a: 100, b: 100, c: 100 };
  // Holding a (centre 50): past b's middle (160) it goes after b.
  expect(dropIndex(stackColumn(ids, heights, 'a', 0, 100, 0, 10).others, 170)).toBe(1);
  // Now b sits where a was (middle 50): the card must come back above 50 to go before b again.
  const moved = stackColumn(ids, heights, 'a', 1, 100, 0, 10).others;
  expect(dropIndex(moved, 120)).toBe(1);
  expect(dropIndex(moved, 40)).toBe(0);
});

test('the column under a finger: 325 pt columns, 12 pt apart, after 20 pt', () => {
  expect(columnAt(10, 20, 325, 12, 4)).toBe(-1);
  expect(columnAt(20, 20, 325, 12, 4)).toBe(0);
  expect(columnAt(345, 20, 325, 12, 4)).toBe(0);
  expect(columnAt(350, 20, 325, 12, 4)).toBe(-1);
  expect(columnAt(357, 20, 325, 12, 4)).toBe(1);
  expect(columnAt(20 + 3 * 337 + 5, 20, 325, 12, 4)).toBe(3);
  expect(columnAt(20 + 4 * 337 + 5, 20, 325, 12, 4)).toBe(-1);
});

test('a column scrolls by itself only near its ends, faster closer to them', () => {
  expect(edgeSpeed(300, 0, 600, 56, 900)).toBe(0);
  expect(edgeSpeed(28, 0, 600, 56, 900)).toBe(-450);
  expect(edgeSpeed(-20, 0, 600, 56, 900)).toBe(-900);
  expect(edgeSpeed(572, 0, 600, 56, 900)).toBe(450);
  expect(edgeSpeed(700, 0, 600, 56, 900)).toBe(900);
  // Too short to have two edges: no scrolling.
  expect(edgeSpeed(10, 0, 100, 56, 900)).toBe(0);
});

test('a card held at a side of the board points at the next column', () => {
  expect(sideOf(10, 393, 40)).toBe(-1);
  expect(sideOf(200, 393, 40)).toBe(0);
  expect(sideOf(380, 393, 40)).toBe(1);
});

test('the card tilts with sideways speed, up to a cap', () => {
  expect(tiltFor(0)).toBe(0);
  expect(tiltFor(100)).toBeCloseTo(1.2);
  expect(tiltFor(-5000)).toBe(-TILT_CAP);
});

test('the tilt spring settles on its target', () => {
  let state = { x: 0, v: 0 };
  for (let frame = 0; frame < 120; frame += 1) state = springStep(state.x, state.v, 4, 320, 19, 1 / 60);
  expect(state.x).toBeCloseTo(4, 2);
});

const rows = (items: ColumnItem[]) => items.map((item) => (item.kind === 'gap' ? 'gap' : item.held ? `(${item.card.id})` : item.card.id));

test('while held, the card folds away where it was and a gap shows where it will land', () => {
  const cards = column('todo', ['a', 'b', 'c']).cards;
  // Picked up: the gap is where the card was.
  expect(rows(columnItems(cards, 'a', 0))).toEqual(['(a)', 'gap', 'b', 'c']);
  // Moved down past b and c.
  expect(rows(columnItems(cards, 'a', 2))).toEqual(['(a)', 'b', 'c', 'gap']);
  expect(rows(columnItems(cards, 'c', 1))).toEqual(['a', 'gap', 'b', '(c)']);
  // Held over another column: the card stays folded here, the gap is there.
  expect(rows(columnItems(cards, 'b', null))).toEqual(['a', '(b)', 'c']);
  expect(rows(columnItems(column('done', ['d']).cards, null, 0))).toEqual(['gap', 'd']);
  expect(rows(columnItems(column('done', ['d']).cards, null, 5))).toEqual(['d', 'gap']);
  expect(rows(columnItems([], null, 0))).toEqual(['gap']);
  // Nothing held: the column as it is.
  expect(rows(columnItems(cards, null, null))).toEqual(['a', 'b', 'c']);
  const columns = [column('todo', ['a', 'b', 'c']), column('done', ['d'])];
  expect(placeOf(columns, 'd')).toEqual({ column: 1, index: 0 });
  expect(placeOf(columns, 'zz')).toBe(null);
});

test('the tab row scrolls just enough to show the selected tab whole', () => {
  // Viewport 393, content 600, 20 pt margin.
  expect(tabScrollTarget({ x: 100, width: 80 }, 0, 393, 600, 20)).toBe(0);
  expect(tabScrollTarget({ x: 480, width: 100 }, 0, 393, 600, 20)).toBe(207);
  expect(tabScrollTarget({ x: 20, width: 100 }, 207, 393, 600, 20)).toBe(0);
  expect(tabScrollTarget({ x: 300, width: 100 }, 150, 393, 600, 20)).toBe(150);
  // Never past the end.
  expect(tabScrollTarget({ x: 560, width: 60 }, 0, 393, 600, 20)).toBe(207);
});

test('the bin sits above the tab bar and catches a finger just above it', () => {
  // An 800 pt board with 90 pt under the tab bar: the bin is 64 pt tall, 12 pt above the bar.
  expect(binTop(800, 90)).toBe(800 - 90 - 12 - 64);
  expect(overBin(binTop(800, 90) + 10, 800, 90)).toBe(true);
  expect(overBin(binTop(800, 90) - 20, 800, 90)).toBe(true);
  expect(overBin(binTop(800, 90) - 40, 800, 90)).toBe(false);
  expect(overBin(300, 800, 90)).toBe(false);
  // Under the tab bar is not the bin.
  expect(overBin(790, 800, 90)).toBe(false);
});

describe('boardColumnWidth', () => {
  it('keeps the mockup column on a phone and in a narrow window', () => {
    expect(boardColumnWidth(393, false)).toBe(325);
    expect(boardColumnWidth(375, false)).toBe(315);
    expect(boardColumnWidth(1366, false)).toBe(325);
  });

  it('fits whole columns beside the list on an iPad', () => {
    // 1366 landscape less the 360 pt list: three columns.
    expect(boardColumnWidth(1006, true)).toBe(314);
    // 1024 portrait less the list: two.
    expect(boardColumnWidth(664, true)).toBe(306);
    // 820 portrait less the list: one, and the phone's column with the next peeking.
    expect(boardColumnWidth(500, true)).toBe(325);
  });
});

describe('several columns in view (iPad)', () => {
  it('counts the whole columns that fit', () => {
    expect(columnsInView(393, 325, 12, 20)).toBe(1);
    expect(columnsInView(1006, 314, 12, 20)).toBe(3);
    expect(columnsInView(664, 306, 12, 20)).toBe(2);
  });

  it('holds a card over the column under the finger', () => {
    // Columns 314 wide, 12 apart, from x = 20; the board turned to column 1.
    const at = (x: number, last = 1) => heldColumn(x, 326, 1, 3, 20, 314, 12, 4, last);
    expect(at(100)).toBe(1);
    expect(at(400)).toBe(2);
    expect(at(700)).toBe(3);
    // Between two columns: the one it was over.
    expect(at(338, 2)).toBe(2);
  });

  it('keeps the phone rule with one column in view', () => {
    expect(heldColumn(700, 0, 2, 1, 20, 325, 12, 4, 0)).toBe(2);
  });
});
