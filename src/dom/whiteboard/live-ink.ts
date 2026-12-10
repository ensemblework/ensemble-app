import { getStroke, type StrokeOptions } from 'perfect-freehand';

import type { DrawnPart, DrawnStroke } from '@/api/hub/whiteboard-live';

/**
 * Other people's strokes in progress and cursors, as the canvas draws them over the board. Pure (no DOM, no
 * Excalidraw), so native code and tests share it with the canvas.
 *
 * The outline is the web's (ensemblework/ensemble, packages/drawing/src/stroke.ts), which is Excalidraw 0.18.1's
 * `getFreeDrawSvgPath`: `perfect-freehand@1.2.0` with size = strokeWidth × 4.25, thinning 0.6, smoothing 0.5,
 * streamline 0.5, an ease-out-sine easing, and the outline joined into quadratic curves with numbers cut to two
 * decimals. So a stroke looks the same in progress here, on the web, and once it lands on the canvas.
 */

/** A stroke in progress, in Excalidraw's freedraw fields: points relative to `x`/`y`, in scene units. */
export type LiveStrokeElement = {
  id: string;
  x: number;
  y: number;
  points: [number, number][];
  pressures: number[];
  simulatePressure: boolean;
  strokeColor: string;
  strokeWidth: number;
  opacity: number;
};

/** What the canvas draws for one stroke: its key (`account:client:stroke`) and the stroke so far. */
export type CanvasStroke = { key: string; element: LiveStrokeElement };

/** Another screen's pointer, in scene units, with the name and colour the board gave its person. */
export type CanvasCursor = { key: string; x: number; y: number; name: string; color: string; down: boolean };

/** The canvas's scroll and zoom (Excalidraw's `onScrollChange`). */
export type LiveViewport = { scrollX: number; scrollY: number; zoom: number };

/**
 * What native sends the canvas, so a push carries only what changed (each crosses the bridge as JSON): a stroke
 * whole (`from` 0, the first time) or its points from `from` on, the keys of strokes gone, and the cursors when
 * they changed (null: as they were).
 */
export type LiveStrokePart = { key: string; from: number; element: LiveStrokeElement };
export type LiveUpdate = { strokes: LiveStrokePart[]; gone: string[]; cursors: CanvasCursor[] | null };
/** What the canvas draws. */
export type LiveShown = { strokes: CanvasStroke[]; cursors: CanvasCursor[] };

export const NO_LIVE: LiveShown = { strokes: [], cursors: [] };

/**
 * The canvas's side of a push: strokes not in it keep their objects (so their outline is not worked out again), a
 * part is added to its stroke when it follows on, and a part that does not is skipped until a whole copy comes.
 */
export function applyLiveUpdate(shown: LiveShown, update: LiveUpdate): LiveShown {
  const gone = new Set(update.gone);
  const byKey = new Map(shown.strokes.filter((stroke) => !gone.has(stroke.key)).map((stroke) => [stroke.key, stroke]));
  for (const part of update.strokes) {
    const had = byKey.get(part.key);
    if (part.from === 0) {
      byKey.set(part.key, { key: part.key, element: part.element });
      continue;
    }
    if (!had || had.element.points.length !== part.from) continue;
    const points = [...had.element.points, ...part.element.points];
    const whole = had.element.pressures.length === had.element.points.length && part.element.pressures.length === part.element.points.length;
    byKey.set(part.key, {
      key: part.key,
      element: { ...part.element, points, pressures: whole ? [...had.element.pressures, ...part.element.pressures] : [], simulatePressure: part.element.simulatePressure || !whole },
    });
  }
  const strokes = [...byKey.values()];
  const cursors = update.cursors ?? shown.cursors;
  return strokes.length || cursors.length ? { strokes, cursors } : NO_LIVE;
}

/** Whether two copies of a stroke draw the same outline (a copy from the bridge is a new object every time). */
export function sameStroke(a: LiveStrokeElement, b: LiveStrokeElement): boolean {
  return (
    a === b ||
    (a.id === b.id &&
      a.points.length === b.points.length &&
      a.x === b.x &&
      a.y === b.y &&
      a.strokeColor === b.strokeColor &&
      a.strokeWidth === b.strokeWidth &&
      a.opacity === b.opacity &&
      a.simulatePressure === b.simulatePressure)
  );
}

/** Whether this person's pointer is reported: only while it is shared, and never a finger moving the board in Look on a phone. */
export function mayReportPointer(input: { shareLive?: boolean; phone: boolean; tool: string }): boolean {
  return Boolean(input.shareLive) && !(input.phone && input.tool === 'look');
}

/** What the canvas reports of the stroke being drawn: the points since its last report of that stroke, or null for none new. */
export function strokeReport(stroke: DrawnStroke, reported: { id: string; count: number } | null): DrawnPart | null {
  const from = reported && reported.id === stroke.id && reported.count <= stroke.points.length ? reported.count : 0;
  if (from > 0 && from === stroke.points.length) return null;
  const pressures = stroke.pressures?.length === stroke.points.length ? stroke.pressures.slice(from) : [];
  return { ...stroke, from, points: stroke.points.slice(from), pressures };
}

function channel(hex: string, at: number): number {
  const value = parseInt(hex.slice(at, at + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(colour: string): number | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour.trim());
  if (!match) return null;
  const hex = match[1]!.length === 3 ? [...match[1]!].map((digit) => digit + digit).join('') : match[1]!;
  return 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 2) + 0.0722 * channel(hex, 4);
}

const LABEL_LIGHT = '#ffffff';
const LABEL_DARK = '#1e1e1e';

/** The name label's text on a person's colour: white or near black, whichever reads better (WCAG contrast). */
export function labelInk(colour: string): string {
  const background = luminance(colour);
  if (background === null) return LABEL_LIGHT;
  const dark = luminance(LABEL_DARK)!;
  return (1.05) / (background + 0.05) >= (background + 0.05) / (dark + 0.05) ? LABEL_LIGHT : LABEL_DARK;
}

const SIZE_PER_STROKE_WIDTH = 4.25;
const easeOutSine = (t: number) => Math.sin((t * Math.PI) / 2);

function strokeOptions(stroke: Pick<LiveStrokeElement, 'strokeWidth' | 'simulatePressure'>, last: boolean): StrokeOptions {
  return { simulatePressure: stroke.simulatePressure, size: stroke.strokeWidth * SIZE_PER_STROKE_WIDTH, thinning: 0.6, smoothing: 0.5, streamline: 0.5, easing: easeOutSine, last };
}

/** Excalidraw's input points: pressures ride along unless pressure is simulated; an empty stroke is one dot. */
function inputPoints(stroke: Pick<LiveStrokeElement, 'points' | 'pressures' | 'simulatePressure'>): number[][] {
  if (stroke.simulatePressure) return stroke.points.map(([x, y]) => [x, y]);
  if (!stroke.points.length) return [[0, 0, 0.5]];
  return stroke.points.map(([x, y], index) => [x, y, stroke.pressures[index] ?? 0.5]);
}

/** A number written as Excalidraw writes it: cut (not rounded) to two decimals, any exponent dropped. */
export function cut(n: number): string {
  const text = String(n);
  const dot = text.indexOf('.');
  if (dot < 0) return text;
  let end = dot + 1;
  const stop = Math.min(text.length, dot + 3);
  while (end < stop) {
    const code = text.charCodeAt(end);
    if (code < 48 || code > 57) break;
    end += 1;
  }
  return text.slice(0, end);
}

/** Excalidraw's `getSvgPathFromStroke`: quadratic curves through the outline's midpoints. */
export function svgPathFromOutline(points: number[][]): string {
  if (!points.length) return '';
  const first = points[0]!;
  const start = `${cut(first[0]!)},${cut(first[1]!)}`;
  const parts = [`M ${start} Q`];
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i]!;
    const next = i === points.length - 1 ? first : points[i + 1]!;
    parts.push(`${cut(point[0]!)},${cut(point[1]!)} ${cut((point[0]! + next[0]!) / 2)},${cut((point[1]! + next[1]!) / 2)}`);
  }
  parts.push(`L ${start} Z`);
  return parts.join(' ');
}

/** A stroke's path in its own coordinates (relative to `x`/`y`); one in progress has no finished end (`last` false). */
export function strokeSvgPath(stroke: Pick<LiveStrokeElement, 'points' | 'pressures' | 'simulatePressure' | 'strokeWidth'>, last = false): string {
  return svgPathFromOutline(getStroke(inputPoints(stroke), strokeOptions(stroke, last)));
}

/** The strokes' layer sits in the scene's scroll and zoom: one transform, so panning redraws no outline. */
export function inkTransform(view: LiveViewport): string {
  return `scale(${view.zoom}) translate(${view.scrollX}px, ${view.scrollY}px)`;
}

/** A cursor keeps its size on screen: only its place follows the scroll and zoom. */
export function cursorTransform(cursor: Pick<CanvasCursor, 'x' | 'y'>, view: LiveViewport): string {
  return `translate(${(cursor.x + view.scrollX) * view.zoom}px, ${(cursor.y + view.scrollY) * view.zoom}px)`;
}
