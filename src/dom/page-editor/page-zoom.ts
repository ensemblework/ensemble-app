import { clampZoom } from '@/dom/file-annotate/file-pages';

/**
 * Pinch to zoom a page (docs/SYSTEM_DESIGN.md §3, "Zoom"), as GoodNotes and Freeform zoom while a pen writes: two
 * fingers pinch, the point between them stays under them, and the text is drawn scaled (a CSS transform on the text,
 * crisp once the pinch settles) while the ink and its paper are drawn at the zoom by their own layout, so every box
 * the ink measures stays on screen and nothing it stores changes with the zoom. The page's web view does not scroll:
 * across, the page scrolls in the web view (`overflow-x`); down, native scrolls it, so a pinch ends by asking native
 * to scroll by how far the point moved down (`scrollBy`). Pure, so it is tested without a browser.
 */

/**
 * A pinch as it started: the fingers' distance and midpoint (in the web view's pixels), the zoom and the scroll
 * across then, and where the page's text box was (its top left in the web view's pixels, as laid out at that zoom).
 */
export type PinchStart = { distance: number; clientX: number; clientY: number; zoom: number; scrollLeft: number; left: number; top: number };

/** Where the fingers are now. */
export type PinchNow = { distance: number; clientX: number; clientY: number };

/** The page's point under the fingers when the pinch started, in its own (unzoomed) pixels from its text box's corner. */
export function pinchPoint(start: PinchStart): { x: number; y: number } {
  return { x: (start.clientX - start.left) / start.zoom, y: (start.clientY - start.top) / start.zoom };
}

/** The zoom a pinch has reached: from the zoom it started at, by how far the fingers spread, never under 100%. */
export function pinchZoom(start: PinchStart, now: PinchNow): number {
  return clampZoom((start.zoom * now.distance) / Math.max(1, start.distance));
}

/**
 * How the text box is shown while the pinch runs, before it is laid out at the new zoom: as laid out at the start's
 * zoom, moved and scaled (origin its top left) so the point under the fingers stays under them.
 */
export function pinchPreview(start: PinchStart, now: PinchNow): { x: number; y: number; scale: number } {
  const zoom = pinchZoom(start, now);
  const point = pinchPoint(start);
  return { x: now.clientX - start.left - point.x * zoom, y: now.clientY - start.top - point.y * zoom, scale: zoom / start.zoom };
}

/**
 * Where the page goes once the pinch ends at its zoom: the web view's scroll across (kept inside the page) and how
 * far native scrolls down, so the point under the fingers stays there.
 */
export function pinchSettle(start: PinchStart, now: PinchNow, width: number): { zoom: number; scrollLeft: number; scrollBy: number } {
  const zoom = pinchZoom(start, now);
  const point = pinchPoint(start);
  // `width`: the text's own width; the page is as much wider once zoomed, and no more can scroll across.
  const most = Math.max(0, width * zoom - width);
  const scrollLeft = start.left + start.scrollLeft + point.x * zoom - now.clientX;
  return { zoom, scrollLeft: Math.min(most, Math.max(0, scrollLeft)), scrollBy: start.top + point.y * zoom - now.clientY };
}
