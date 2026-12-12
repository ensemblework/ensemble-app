import { barOrigin, defaultPlace, placeKey, snapPlace, titleRoom } from './ink-bar-place';

const screen = { width: 1024, height: 1366 };
const area = { top: 100, bottom: 30, left: 16, right: 16 };
const flat = { width: 480, height: 54 };
const upright = { width: 54, height: 420 };

test('a place is a point along an edge of the free area, inside it', () => {
  expect(barOrigin({ edge: 'top', along: 1 }, screen, area, flat)).toEqual({ x: 1024 - 16 - 480, y: 100 });
  expect(barOrigin({ edge: 'bottom', along: 0.5 }, screen, area, flat)).toEqual({ x: 16 + (1024 - 32 - 480) / 2, y: 1366 - 30 - 54 });
  expect(barOrigin({ edge: 'left', along: 0 }, screen, area, upright)).toEqual({ x: 16, y: 100 });
  expect(barOrigin({ edge: 'right', along: 1 }, screen, area, upright)).toEqual({ x: 1024 - 16 - 54, y: 1366 - 30 - 420 });
  // A stored place past an end stays inside.
  expect(barOrigin({ edge: 'top', along: 3 }, screen, area, flat).x).toBe(1024 - 16 - 480);
  // A bar wider than the area keeps its start.
  expect(barOrigin({ edge: 'top', along: 0.5 }, { width: 300, height: 600 }, area, flat).x).toBe(16);
});

test('a bar let go snaps to the nearest edge, where along it its middle was', () => {
  // Near the bottom, left of centre.
  expect(snapPlace({ x: 100, y: 1200 }, screen, area, flat)).toEqual({ edge: 'bottom', along: expect.closeTo((100 - 16) / (1024 - 32 - 480), 5) });
  // Dragged against the right side, half way down.
  const right = snapPlace({ x: 980, y: 600 }, screen, area, flat);
  expect(right.edge).toBe('right');
  expect(right.along).toBeCloseTo((600 + 27 - 100) / (1366 - 130), 5);
  // On a phone, the sides are reached as easily as the top and bottom (measured against the room across).
  const phone = { width: 393, height: 852 };
  expect(snapPlace({ x: 5, y: 400 }, phone, { top: 100, bottom: 40, left: 6, right: 6 }, { width: 54, height: 360 }).edge).toBe('left');
  // Snapping again where it lies leaves it there.
  const place = snapPlace({ x: 300, y: 100 }, screen, area, flat);
  expect(place.edge).toBe('top');
  const origin = barOrigin(place, screen, area, flat);
  expect(snapPlace(origin, screen, area, flat)).toEqual(place);
});

test('a bar starts at the top trailing end on an iPad and on a file, and at the bottom on a phone', () => {
  expect(defaultPlace('page', true)).toEqual({ edge: 'top', along: 1 });
  expect(defaultPlace('page', false)).toEqual({ edge: 'bottom', along: 0.5 });
  expect(defaultPlace('diagram', false)).toEqual({ edge: 'bottom', along: 0.5 });
  expect(defaultPlace('file', false)).toEqual({ edge: 'top', along: 1 });
  // Each context and layout remembers its own.
  expect(new Set([placeKey('page', true), placeKey('page', false), placeKey('diagram', true), placeKey('file', true)]).size).toBe(4);
});

test("a page's title makes way for a bar on its line: it stops short of it, or moves below it", () => {
  const title = { start: 174, end: 850 };
  // At the trailing end (an iPad): the title stops short of it.
  expect(titleRoom(title, { start: 530, end: 1008 }, 54)).toEqual({ left: 0, right: 850 - 530 + 8, top: 0 });
  // At the leading end: the title starts after it.
  expect(titleRoom(title, { start: 16, end: 300 }, 54)).toEqual({ left: 300 - 174 + 8, right: 0, top: 0 });
  // Over most of the line (a phone's bar): below it instead.
  expect(titleRoom({ start: 22, end: 371 }, { start: 15, end: 377 }, 54)).toEqual({ left: 0, right: 0, top: 62 });
  // Clear of the line, or no bar: nothing.
  expect(titleRoom(title, { start: 860, end: 1000 }, 54)).toEqual({ left: 0, right: 0, top: 0 });
  expect(titleRoom(title, null, 54)).toEqual({ left: 0, right: 0, top: 0 });
});
