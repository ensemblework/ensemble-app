import type { BoardCard, BoardColumnView } from '@/api/hub/boards';

/**
 * The board's drag and drop, as plain functions: the gesture and frame worklets in
 * `board-pager.tsx` call them on the UI thread, and the tests call them in Node. Feel numbers
 * come from the Ensemble web board (`apps/hub-web/components/motion/board-drag/board-drag.js`,
 * the "expressive" style), so a card lifts, tilts and lands the same way on both.
 */

/** Long-press before a card lifts; moving first (more than about 10 pt) scrolls instead. */
export const LIFT_DELAY = 380;
/** Lifted card: scale and the spring it lifts and lands with (stiffness, damping). */
export const LIFT_SCALE = 1.035;
export const LIFT_SPRING = { stiffness: 420, damping: 24, mass: 1 } as const;
/** The drop spring stops once the card is still to the eye, so the move lands without a wait. */
export const DROP_SPRING = { stiffness: 260, damping: 22, mass: 1, energyThreshold: 1e-5 } as const;
/** Tilt follows the finger's sideways speed: degrees per point per second, capped. */
export const TILT_PER_SPEED = 0.012;
export const TILT_CAP = 6;
export const TILT_SPRING = { stiffness: 320, damping: 19 } as const;
/** A small resting tilt, so a lifted card that is held still still looks picked up. */
export const TILT_REST = 1.5;
/** How far the finger moves from where the card lifted before the board's sides and ends react. */
export const ARM_DISTANCE = 16;
/** Points from the top or bottom of a column where it scrolls by itself, and its top speed. */
export const AUTOSCROLL_EDGE = 56;
export const AUTOSCROLL_SPEED = 900;
/** Points from a side of the board where a held card waits to go to the next column. */
export const SIDE_EDGE = 40;
/** How long the card rests at a side before the board turns to the next column, and after that. */
export const SIDE_DWELL = 420;
export const SIDE_REPEAT = 750;

/** A card's place in its column's content: top and height, in points. */
export type CardBox = { y: number; h: number };
export type StackedCard = CardBox & { id: string };

/**
 * Where a column's cards are, worked out from their heights rather than read back from layout
 * (which comes late, and on the web only when a size changes): the cards stack from `top`,
 * `spacing` apart. The held card is left out (it is folded away); the gap, when the column has it,
 * sits before the other card at `gapAt` and is as tall as the held card.
 */
export function stackColumn(
  ids: readonly string[],
  heights: Readonly<Record<string, number>>,
  heldId: string | null,
  gapAt: number | null,
  gapHeight: number,
  top: number,
  spacing: number,
): { others: StackedCard[]; gapY: number } {
  'worklet';
  const others: StackedCard[] = [];
  let y = top;
  let gapY = -1;
  for (const id of ids) {
    if (id === heldId) continue;
    if (gapAt !== null && gapY < 0 && others.length === gapAt) {
      gapY = y;
      y += gapHeight + spacing;
    }
    const h = heights[id] ?? 0;
    others.push({ id, y, h });
    y += h + spacing;
  }
  if (gapAt !== null && gapY < 0) gapY = y;
  return { others, gapY };
}

/**
 * Where a card dropped with its centre at `centre` goes among the column's other cards (top to
 * bottom, without the card itself): past a card's middle, it goes after that card.
 */
export function dropIndex(others: readonly CardBox[], centre: number): number {
  'worklet';
  let index = 0;
  for (const box of others) {
    if (box.y + box.h / 2 < centre) index += 1;
    else break;
  }
  return index;
}

/** The card at `y` in a column's content, or null (a gap, the space under the last card). */
export function hitCard(cards: readonly StackedCard[], y: number): StackedCard | null {
  'worklet';
  for (const card of cards) if (y >= card.y && y <= card.y + card.h) return card;
  return null;
}

/**
 * The column under `x` (in the board's scrolled content: columns `width` wide, `gap` apart,
 * after `pad`), or -1 in a gap or past the last column.
 */
export function columnAt(x: number, pad: number, width: number, gap: number, count: number): number {
  'worklet';
  const inside = x - pad;
  if (inside < 0) return -1;
  const column = Math.floor(inside / (width + gap));
  if (column >= count) return -1;
  return inside - column * (width + gap) <= width ? column : -1;
}

/**
 * How fast a list scrolls by itself while a card is held at `y` in a viewport from `start` to
 * `end`: nothing until `edge` points from an end, then faster towards it, up to `max` points a
 * second. Negative scrolls up.
 */
export function edgeSpeed(y: number, start: number, end: number, edge: number, max: number): number {
  'worklet';
  if (end - start < edge * 2) return 0;
  if (y < start + edge) return -max * Math.min(1, (start + edge - y) / edge);
  if (y > end - edge) return max * Math.min(1, (y - (end - edge)) / edge);
  return 0;
}

/** Which side of the board a finger at `x` rests on: -1 left, 1 right, 0 neither. */
export function sideOf(x: number, width: number, edge: number): -1 | 0 | 1 {
  'worklet';
  if (x < edge) return -1;
  if (x > width - edge) return 1;
  return 0;
}

/** The tilt, in degrees, for a finger moving sideways at `speed` points a second. */
export function tiltFor(speed: number): number {
  'worklet';
  return Math.max(-TILT_CAP, Math.min(TILT_CAP, speed * TILT_PER_SPEED));
}

/** One step of a damped spring (as the web board's `Spring`): returns the new value and speed. */
export function springStep(x: number, v: number, target: number, stiffness: number, damping: number, dt: number): { x: number; v: number } {
  'worklet';
  const steps = Math.max(1, Math.ceil(dt * 240));
  const h = dt / steps;
  let pos = x;
  let vel = v;
  for (let i = 0; i < steps; i += 1) {
    const a = stiffness * (target - pos) - damping * vel;
    vel += a * h;
    pos += vel * h;
  }
  return { x: pos, v: vel };
}

/** One row a column draws while a card is held: a card (the held one folded away), or the gap. */
export type ColumnItem = { kind: 'card'; card: BoardCard; held: boolean } | { kind: 'gap' };

/**
 * The rows of a column while a card is held: its cards in their order, the held card folded away
 * where it was (it stays mounted, so the touch that holds it keeps going), and the gap where it
 * will land. `gapAt` counts the other cards; null when the gap is in another column.
 */
export function columnItems(cards: readonly BoardCard[], heldId: string | null, gapAt: number | null): ColumnItem[] {
  const items: ColumnItem[] = [];
  let others = 0;
  let placed = gapAt === null;
  for (const card of cards) {
    if (card.id === heldId) {
      items.push({ kind: 'card', card, held: true });
      continue;
    }
    if (!placed && others === gapAt) {
      items.push({ kind: 'gap' });
      placed = true;
    }
    items.push({ kind: 'card', card, held: false });
    others += 1;
  }
  if (!placed) items.push({ kind: 'gap' });
  return items;
}

/** Where a card starts: its column and its place there. */
export function placeOf(columns: readonly BoardColumnView[], cardId: string): { column: number; index: number } | null {
  for (let column = 0; column < columns.length; column += 1) {
    const index = columns[column]!.cards.findIndex((card) => card.id === cardId);
    if (index >= 0) return { column, index };
  }
  return null;
}

/**
 * How far the tab row scrolls so the selected tab is fully in view, `margin` points from the
 * edge: it moves only as much as it must, never past either end.
 */
export function tabScrollTarget(tab: { x: number; width: number }, scroll: number, viewport: number, content: number, margin: number): number {
  const max = Math.max(0, content - viewport);
  let next = scroll;
  if (tab.x - margin < scroll) next = tab.x - margin;
  else if (tab.x + tab.width + margin > scroll + viewport) next = tab.x + tab.width + margin - viewport;
  return Math.max(0, Math.min(max, next));
}

/** The bin a held card can be dropped on to delete it: its height and its gap above the bottom. */
export const BIN_HEIGHT = 64;
export const BIN_GAP = 12;
/** The finger counts as over the bin a little above it too, so a card's middle need not reach it. */
export const BIN_REACH = 28;

/** The top of the bin, in the board's own points (the board is `height` tall, the tab bar covers `bottomInset`). */
export function binTop(height: number, bottomInset: number): number {
  'worklet';
  return height - bottomInset - BIN_GAP - BIN_HEIGHT;
}

/** Whether a finger at `y` is over the bin. */
export function overBin(y: number, height: number, bottomInset: number): boolean {
  'worklet';
  return y >= binTop(height, bottomInset) - BIN_REACH && y <= height - bottomInset;
}

/**
 * A board column's width. On a phone (and in a narrow window) it is the
 * mockup's 325 pt, the next column peeking in. Beside the list on an iPad,
 * when two or more columns of at least `min` fit, they share the pane exactly,
 * so the board shows whole columns and stops at its last one.
 */
export function boardColumnWidth(paneWidth: number, split: boolean, { column = 325, gap = 12, pad = 20, min = 280 } = {}): number {
  const phone = Math.min(column, paneWidth - pad * 2 - 20);
  if (!split) return phone;
  const room = paneWidth - pad * 2;
  const fit = Math.floor((room + gap) / (min + gap));
  return fit >= 2 ? Math.floor((room - gap * (fit - 1)) / fit) : phone;
}

/** How many whole columns fit across a board `width` wide (1 on a phone, more beside the list on an iPad). */
export function columnsInView(width: number, columnWidth: number, gap: number, pad: number): number {
  'worklet';
  return Math.max(1, Math.floor((width - pad + gap) / (columnWidth + gap)));
}

/**
 * The column a held card is over. On a phone it is the board's current column
 * (the next one only peeks in). With several columns in view (an iPad), it is
 * the one under the finger, and while the finger is between two, the one it
 * was over.
 */
export function heldColumn(fingerX: number, pagerX: number, page: number, inView: number, pad: number, width: number, gap: number, count: number, last: number): number {
  'worklet';
  if (inView <= 1) return page;
  const under = columnAt(fingerX + pagerX, pad, width, gap, count);
  if (under >= page && under < page + inView) return under;
  return last >= page && last < page + inView ? last : page;
}
