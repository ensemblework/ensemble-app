import { nodeAnchorFor } from '@/vendor/drawing';

/**
 * What the app reads from a diagram's picture (the hub's SVG, `GET /api/diagrams/:id/svg?ink=0&boxes=1`): its
 * view box, in diagram coordinates, and each block's and text box's box (`data-block`, `data-box`), so ink hangs on
 * them as in the web's editor. Plain string reading: it runs on both sides of the bridge.
 */

export type PictureBox = { id: string; x: number; y: number; w: number; h: number };
export type Picture = { x: number; y: number; w: number; h: number; boxes: PictureBox[] };

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'" };
const unescape = (value: string) => value.replace(/&(?:amp|lt|gt|quot|#39|apos);/g, (entity) => ENTITIES[entity] ?? entity);

/** The picture's view box and block boxes; null when it is not a picture of the hub's (no view box). */
export function readPicture(svg: string): Picture | null {
  const open = /<svg\b[^>]*>/.exec(svg)?.[0];
  const box = open ? /\bviewBox="\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(open) : null;
  if (!box) return null;
  const [x, y, w, h] = box.slice(1).map(Number) as [number, number, number, number];
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
  const boxes: PictureBox[] = [];
  for (const match of svg.matchAll(/\bdata-block="([^"]*)"\s+data-box="([^"]*)"/g)) {
    const [bx, by, bw, bh] = match[2]!.trim().split(/\s+/).map(Number);
    if ([bx, by, bw, bh].every((value) => Number.isFinite(value)) && bw! > 0 && bh! > 0) boxes.push({ id: unescape(match[1]!), x: bx!, y: by!, w: bw!, h: bh! });
  }
  return { x, y, w, h, boxes };
}

/** The smallest a picture is drawn: its labels stay readable, and a wider diagram scrolls sideways instead. */
export const MIN_SCALE = 0.8;

/**
 * How much the picture is scaled to fill `width` (points or CSS pixels): never above 2× (a small diagram stays
 * sharp, not huge), never below `MIN_SCALE` (a wide diagram on a phone scrolls sideways rather than shrinking).
 */
export function fitScale(picture: Pick<Picture, 'w'>, width: number): number {
  if (!(width > 0)) return 1;
  return Math.max(MIN_SCALE, Math.min(2, width / picture.w));
}

/** A ring drawn around a block (a closed loop whose box holds exactly that block) marks it, as on the web. */
function ringedBlock(box: { x: number; y: number; w: number; h: number }, targets: readonly PictureBox[]): PictureBox | null {
  const inside = targets.filter((rect) => rect.x >= box.x && rect.y >= box.y && rect.x + rect.w <= box.x + box.w && rect.y + rect.h <= box.y + box.h);
  return inside.length === 1 ? inside[0]! : null;
}

/**
 * The block a finished stroke hangs on (diagram coordinates), as the web's editor decides it
 * (apps/hub-web/components/diagrams/diagram-ink.tsx): the smallest block or text box its box lies wholly inside,
 * else, for a closed loop, the one block it rings; null for free ink.
 */
export function blockUnder(bounds: { minX: number; minY: number; maxX: number; maxY: number }, shape: string, targets: readonly PictureBox[]): PictureBox | null {
  const box = { x: bounds.minX, y: bounds.minY, w: bounds.maxX - bounds.minX, h: bounds.maxY - bounds.minY };
  return nodeAnchorFor(box, targets) ?? (shape === 'loop' ? ringedBlock(box, targets) : null);
}

/**
 * The hub's picture made ready for a background under it (ensemble's diagram paper): its own snap dots are taken out
 * and its backdrop made clear, so the paper and the backdrop's colour can be drawn under the blocks, ink and arrows.
 * Null when the picture has no backdrop the app knows (it then keeps its own look).
 */
export function clearedBackdrop(svg: string): { svg: string; colour: string } | null {
  const backdrop = /<\/defs>\s*<rect\b[^>]*\bfill="(#[0-9a-fA-F]{3,8})"[^>]*\/>/.exec(svg);
  if (!backdrop) return null;
  const clear = backdrop[0].replace(/\bfill="#[0-9a-fA-F]{3,8}"/, 'fill="none"');
  const cleared = svg.replace(backdrop[0], clear).replace(/<rect\b[^>]*\bfill="url\(#udl-dots\)"[^>]*\/>/g, '');
  return { svg: cleared, colour: backdrop[1]! };
}
