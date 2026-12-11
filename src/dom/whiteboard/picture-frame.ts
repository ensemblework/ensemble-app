/** How far (on screen) a picture moves off one already in its place, so the earlier one still shows. */
const NUDGE = 24;

/**
 * Where a picture placed from the phone goes on the whiteboard: in the middle of the view (scene units, from
 * Excalidraw's scroll and zoom), at most 60% of the view and never larger than the picture itself. When something
 * already starts at that spot (the picture before it, placed the same way), it goes down and to the right of it.
 */
export function pictureFrame(view: { scrollX: number; scrollY: number; zoom: number; width: number; height: number }, picture: { width: number; height: number }, taken: readonly { x: number; y: number }[] = []) {
  const viewWidth = view.width / view.zoom;
  const viewHeight = view.height / view.zoom;
  const scale = Math.min(1, (viewWidth * 0.6) / Math.max(1, picture.width), (viewHeight * 0.6) / Math.max(1, picture.height));
  const width = picture.width * scale;
  const height = picture.height * scale;
  let x = -view.scrollX + (viewWidth - width) / 2;
  let y = -view.scrollY + (viewHeight - height) / 2;
  const step = NUDGE / view.zoom;
  for (let tries = 0; tries < 20 && taken.some((spot) => Math.abs(spot.x - x) < step / 2 && Math.abs(spot.y - y) < step / 2); tries += 1) {
    x += step;
    y += step;
  }
  return { x, y, width, height };
}
