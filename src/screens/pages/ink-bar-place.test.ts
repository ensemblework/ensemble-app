import { barOrigin, defaultPlace, dockedPlace, placeAt, placeKey, snapPlace, titleRoom } from './ink-bar-place';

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

test("a bar let go snaps to the nearest edge (the web's nearestDock), centred there; at its home edge it goes home", () => {
  const home = { edge: 'top' as const, along: 1 };
  // Let go near the bottom: centred along it.
  expect(snapPlace({ x: 300, y: 1300 }, screen, area, home)).toEqual({ edge: 'bottom', along: 0.5 });
  // Against the right side, half way down.
  expect(snapPlace({ x: 1000, y: 600 }, screen, area, home)).toEqual({ edge: 'right', along: 0.5 });
  // Back at the top: the host's own place (an iPad's trailing end under Draw).
  expect(snapPlace({ x: 300, y: 130 }, screen, area, home)).toEqual(home);
  // The release point decides, not the bar (a tall column let go near the bottom goes there).
  const phone = { width: 393, height: 852 };
  expect(snapPlace({ x: 190, y: 790 }, phone, { top: 100, bottom: 40, left: 6, right: 6 }).edge).toBe('bottom');
  expect(snapPlace({ x: 10, y: 400 }, phone, { top: 100, bottom: 40, left: 6, right: 6 }).edge).toBe('left');
});

test('at a side the tools stand in a column only when the area is 560 pt tall or more (else at the bottom)', () => {
  expect(dockedPlace({ edge: 'left', along: 0.5 }, 700)).toEqual({ edge: 'left', along: 0.5 });
  expect(dockedPlace({ edge: 'right', along: 0.5 }, 560)).toEqual({ edge: 'right', along: 0.5 });
  expect(dockedPlace({ edge: 'right', along: 0.5 }, 559)).toEqual({ edge: 'bottom', along: 0.5 });
  expect(dockedPlace({ edge: 'top', along: 1 }, 300)).toEqual({ edge: 'top', along: 1 });
  // Move to at the home edge is the home place.
  expect(placeAt('top', { edge: 'top', along: 1 })).toEqual({ edge: 'top', along: 1 });
  expect(placeAt('left', { edge: 'top', along: 1 })).toEqual({ edge: 'left', along: 0.5 });
});

test('a bar starts at the top trailing end on an iPad and on a file, and at the bottom on a phone', () => {
  expect(defaultPlace('page', true)).toEqual({ edge: 'top', along: 1 });
  expect(defaultPlace('page', false)).toEqual({ edge: 'bottom', along: 0.5 });
  expect(defaultPlace('diagram', false)).toEqual({ edge: 'bottom', along: 0.5 });
  expect(defaultPlace('file', false)).toEqual({ edge: 'top', along: 1 });
  // One remembered place per context on a device, as the web's ensemble.ink.bar.<context>.
  expect([placeKey('page'), placeKey('diagram'), placeKey('file')]).toEqual(['page', 'diagram', 'file']);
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
