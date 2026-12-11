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
