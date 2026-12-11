/**
 * The page arithmetic of file annotation (src/dom/file-annotate/file-annotate.tsx), apart from the DOM so tests
 * reach it: frame keys, fitting a page to the screen, render density, and putting the file's bytes back together.
 */

export type PageSize = { width: number; height: number };

/** The web's canvas key for a page of a file: `file:<id>:<page>`. */
export function frameKey(fileId: string, page: number): string {
  return `file:${fileId}:${page}`;
}

/** CSS pixels per page unit: the page fills the width it has, up to `max` wide. */
export function fitScale(size: PageSize, room: number, max: number): number {
  if (!(size.width > 0) || !(room > 0)) return 0;
  return Math.max(0.1, Math.min(room, max) / size.width);
}

/** The most pixels one rendered page holds (the web's budget): about four 4K screens. */
export const MAX_PIXELS = 16_000_000;

/** Device pixels per CSS pixel for a page's canvas: the screen's density (at most 2), less for a page too big. */
export function renderDensity(size: PageSize, scale: number, devicePixelRatio: number): number {
  let density = Math.min(2, devicePixelRatio || 1);
  while (size.width * size.height * (scale * density) ** 2 > MAX_PIXELS && density > 0.5) density /= 1.5;
  return density;
}

/** The file's bytes once every base64 part is in (parts split at multiples of 4 characters), else null. */
export function assembleParts(parts: readonly (string | undefined)[]): Uint8Array | null {
  if (parts.some((part) => part === undefined)) return null;
  const decoded = parts.map((part) => {
    const binary = atob(part!);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    return bytes;
  });
  const whole = new Uint8Array(decoded.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of decoded) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

/** The base64 of a file in parts of at most `size` characters, each a whole number of 4-character groups. */
export function base64Parts(base64: string, size: number): string[] {
  const step = Math.max(4, size - (size % 4));
  const parts: string[] = [];
  for (let at = 0; at < base64.length; at += step) parts.push(base64.slice(at, at + step));
  return parts.length ? parts : [''];
}

/** The zoom a pinch reaches: from the page fitted to the screen up to three times that. */
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
/** How long after a pinch's last change the pages are drawn again at the new zoom. */
export const ZOOM_SETTLE_MS = 250;

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return ZOOM_MIN;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(zoom * 1000) / 1000));
}

/**
 * Where to scroll during a pinch so the point between the fingers stays under them: the content point under the
 * pinch's start (its scroll and midpoint at the zoom then) is scaled to the zoom now and put under the midpoint now
 * (so moving both fingers pans). In the scroller's own pixels; the padding round the pages is not scaled, so it is
 * close, not exact.
 */
export function pinchScroll(start: { left: number; top: number; x: number; y: number; zoom: number }, now: { x: number; y: number; zoom: number }): { left: number; top: number } {
  const ratio = now.zoom / start.zoom;
  return { left: Math.max(0, (start.left + start.x) * ratio - now.x), top: Math.max(0, (start.top + start.y) * ratio - now.y) };
}

/**
 * Where to scroll so a point of a page (`fx`, `fy`: its fraction across and down the page) lies under the fingers'
 * midpoint (`x`, `y`, in the scroller's box), given the page's box in the scroller's content as laid out now. Exact
 * whatever the centring and the unscaled gaps round the pages.
 */
export function anchorScroll(page: { left: number; top: number; width: number; height: number }, point: { fx: number; fy: number; x: number; y: number }): { left: number; top: number } {
  return { left: Math.max(0, page.left + point.fx * page.width - point.x), top: Math.max(0, page.top + point.fy * page.height - point.y) };
}
