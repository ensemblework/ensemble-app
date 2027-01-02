import { pinchPoint, pinchPreview, pinchSettle, pinchZoom, type PinchStart } from './page-zoom';

const start: PinchStart = { distance: 100, clientX: 200, clientY: 300, zoom: 1, scrollLeft: 0, left: 0, top: 0 };

test('the point between the fingers stays under them while the pinch runs and once it settles', () => {
  const now = { distance: 200, clientX: 200, clientY: 300 };
  expect(pinchZoom(start, now)).toBe(2);
  expect(pinchPoint(start)).toEqual({ x: 200, y: 300 });
  // Preview: the point (200, 300) drawn at twice the size lands back at (200, 300).
  const preview = pinchPreview(start, now);
  expect(preview.scale).toBe(2);
  expect(preview.x + 200 * 2).toBe(200);
  expect(preview.y + 300 * 2).toBe(300);
  // Settled at 200%: the page scrolls 200 across in the web view, and native scrolls 300 down.
  expect(pinchSettle(start, now, 400)).toEqual({ zoom: 2, scrollLeft: 200, scrollBy: 300 });
});

test('a page never zooms under 100%, and its scroll across stays inside it', () => {
  expect(pinchZoom(start, { distance: 40, clientX: 200, clientY: 300 })).toBe(1);
  const zoomed: PinchStart = { ...start, zoom: 3, scrollLeft: 800, left: -800 };
  // Pinching out from 300% to 100% with the fingers near the right: nothing to scroll across at 100%.
  expect(pinchSettle(zoomed, { distance: 33.3, clientX: 390, clientY: 300 }, 400).scrollLeft).toBe(0);
});
