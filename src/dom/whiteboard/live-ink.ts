import { getStroke, type StrokeOptions } from 'perfect-freehand';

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
