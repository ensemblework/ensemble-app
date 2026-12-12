/**
 * Whiteboards mock data: three boards (one archived), the ink on them, their list pictures, and an
 * in-memory drawing API so mock mode opens, draws on and saves a board. Shapes follow
 * src/api/hub/{whiteboards,drawing}.ts. Titles are made up; no emoji.
 */
import type { DrawApi, DrawingDocument, DrawingPageView, StoredElement } from '@/api/hub/drawing';
import type { Whiteboard } from '@/api/hub/whiteboards';

const at = (day: number, hour = 9) => new Date(Date.UTC(2026, 11, day, hour)).toISOString();

let nonce = 1;
const common = (id: string, index: string, x: number, y: number, color: string) => ({
  id,
  index,
  x,
  y,
  angle: 0,
  strokeColor: color,
  backgroundColor: 'transparent',
  fillStyle: 'solid',
  strokeWidth: 2,
  strokeStyle: 'solid',
  roughness: 1,
  opacity: 100,
  groupIds: [],
  frameId: null,
  roundness: null,
  seed: 1000 + nonce,
  version: 2,
  versionNonce: 100 + nonce++,
  isDeleted: false,
  boundElements: null,
  updated: 1,
  link: null,
  locked: false,
});

/** A freehand stroke through `points` (relative to its first point). */
function stroke(id: string, index: string, x: number, y: number, points: [number, number][], color = '#1e1e1e'): StoredElement {
  const xs = points.map(([px]) => px);
  const ys = points.map(([, py]) => py);
  return {
    ...common(id, index, x, y, color),
    type: 'freedraw',
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    points,
    pressures: [],
    simulatePressure: true,
    lastCommittedPoint: null,
  };
}

function box(id: string, index: string, x: number, y: number, width: number, height: number, color = '#1971c2'): StoredElement {
  return { ...common(id, index, x, y, color), type: 'rectangle', width, height, roundness: { type: 3 } };
}

function label(id: string, index: string, x: number, y: number, text: string, color = '#1e1e1e'): StoredElement {
  return {
    ...common(id, index, x, y, color),
    type: 'text',
    width: text.length * 11,
    height: 25,
    text,
    originalText: text,
    fontSize: 20,
    fontFamily: 5,
    textAlign: 'left',
    verticalAlign: 'top',
    containerId: null,
    autoResize: true,
    lineHeight: 1.25,
  };
}

/** A wavy line, for handwriting-like strokes. */
function wave(length: number, height: number, step = 12): [number, number][] {
  const points: [number, number][] = [];
  for (let x = 0; x <= length; x += step) points.push([x, Math.round(Math.sin(x / 9) * height)]);
  return points;
}

const SKETCH: StoredElement[] = [
  label('wb-1-title', 'a0', 40, 30, 'Phone onboarding'),
  box('wb-1-a', 'a1', 40, 90, 180, 110),
  box('wb-1-b', 'a2', 300, 90, 180, 110, '#2f9e44'),
  label('wb-1-a-t', 'a3', 70, 130, 'Sign in'),
  label('wb-1-b-t', 'a4', 330, 130, 'Pair a computer'),
  stroke('wb-1-arrow', 'a5', 222, 145, [[0, 0], [30, -4], [60, 0], [76, 0], [66, -8], [76, 0], [66, 8]], '#e03131'),
  stroke('wb-1-note', 'a6', 60, 250, wave(380, 6)),
  stroke('wb-1-note2', 'a7', 60, 290, wave(300, 5)),
  stroke('wb-1-circle', 'a8', 300, 330, [[0, 0], [40, -20], [90, -10], [110, 30], [80, 70], [20, 70], [-10, 35], [0, 0]], '#1971c2'),
];

const MAP: StoredElement[] = [
  label('wb-2-title', 'a0', 40, 30, 'Q1 planning'),
  stroke('wb-2-1', 'a1', 40, 90, wave(320, 7)),
  stroke('wb-2-2', 'a2', 40, 130, wave(260, 6)),
  stroke('wb-2-3', 'a3', 40, 170, wave(340, 6)),
  box('wb-2-box', 'a4', 420, 70, 160, 140, '#f08c00'),
];

const RETRO: StoredElement[] = [
  label('wb-old-title', 'a0', 40, 30, 'Retro'),
  stroke('wb-old-circle', 'a1', 120, 120, [[0, 0], [60, -30], [130, -10], [150, 50], [100, 110], [20, 100], [-15, 45], [0, 0]], '#2f9e44'),
  stroke('wb-old-note', 'a2', 40, 260, wave(240, 5)),
];

export const mockWhiteboards: Whiteboard[] = [
  { id: 'wb-onboarding', title: 'Phone onboarding', updatedAt: at(9, 16), archivedAt: null, updatedBy: { id: 'u-me', name: 'You' }, seq: 9, elementCount: SKETCH.length, thumbnailSeq: 9, background: null },
  { id: 'wb-planning', title: 'Q1 planning', updatedAt: at(8, 11), archivedAt: null, updatedBy: { id: 'u-mira', name: 'Mira Chen' }, seq: 5, elementCount: MAP.length, thumbnailSeq: 5, background: '#fff9db' },
  { id: 'wb-empty', title: 'Lecture notes', updatedAt: at(7, 10), archivedAt: null, updatedBy: null, seq: 0, elementCount: 0, thumbnailSeq: null, background: null },
  { id: 'wb-old', title: 'Old retro', updatedAt: at(2, 15), archivedAt: at(3, 9), updatedBy: null, seq: 3, elementCount: 3, thumbnailSeq: 3, background: null },
];

const svg = (body: string, background = '#ffffff') =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300" viewBox="0 0 480 300"><rect width="480" height="300" fill="${background}"/>${body}</svg>`)}`;

const THUMBNAILS: Record<string, string> = {
  'wb-onboarding': svg(
    '<rect x="30" y="70" width="150" height="90" rx="12" fill="none" stroke="#1971c2" stroke-width="3"/><rect x="250" y="70" width="150" height="90" rx="12" fill="none" stroke="#2f9e44" stroke-width="3"/><path d="M185 115 h55 m-10 -8 l10 8 l-10 8" fill="none" stroke="#e03131" stroke-width="3"/><path d="M40 210 q30 -14 60 0 t60 0 t60 0 t60 0 t60 0" fill="none" stroke="#1e1e1e" stroke-width="3"/><path d="M40 250 q30 -12 60 0 t60 0 t60 0 t60 0" fill="none" stroke="#1e1e1e" stroke-width="3"/>',
  ),
  'wb-planning': svg(
    '<path d="M40 70 q30 -14 60 0 t60 0 t60 0 t60 0" fill="none" stroke="#1e1e1e" stroke-width="3"/><path d="M40 120 q30 -12 60 0 t60 0 t60 0" fill="none" stroke="#1e1e1e" stroke-width="3"/><path d="M40 170 q30 -12 60 0 t60 0 t60 0 t60 0" fill="none" stroke="#1e1e1e" stroke-width="3"/><rect x="330" y="60" width="120" height="120" rx="12" fill="none" stroke="#f08c00" stroke-width="3"/>',
    '#fff9db',
  ),
  'wb-old': svg('<circle cx="240" cy="150" r="70" fill="none" stroke="#1e1e1e" stroke-width="3"/>'),
};

export function mockWhiteboardThumbnail(id: string): string | null {
  return THUMBNAILS[id] ?? null;
}

/** A small picture for image elements in mock mode. */
export const mockWhiteboardPicture = svg('<circle cx="240" cy="150" r="90" fill="#d0ebff"/>');

/** Each board's page, written to by mock mode's saves. */
const pages = new Map<string, { seq: number; elements: Map<string, StoredElement> }>([
  ['wb-onboarding', { seq: 9, elements: new Map(SKETCH.map((element) => [element.id, element])) }],
  ['wb-planning', { seq: 5, elements: new Map(MAP.map((element) => [element.id, element])) }],
  ['wb-old', { seq: 3, elements: new Map(RETRO.map((element) => [element.id, element])) }],
]);

function pageOf(id: string) {
  let page = pages.get(id);
  if (!page) {
    page = { seq: 0, elements: new Map() };
    pages.set(id, page);
  }
  return page;
}

/** Each mock drawing's background (mock mode keeps it for the launch). */
const backgrounds = new Map<string, string>();

function documentOf(id: string): DrawingDocument {
  return { id, pages: [{ id: `${id}-page`, seq: pageOf(id).seq, elementCount: pageOf(id).elements.size }], background: backgrounds.get(id) ?? 'none' };
}

function view(id: string): DrawingPageView {
  const board = mockWhiteboards.find((row) => row.id === id);
  return { id: `${id}-page`, seq: pageOf(id).seq, settings: { viewBackgroundColor: board?.background ?? undefined } };
}

/** The drawing API in mock mode (whiteboards and pages): every write is accepted. */
export const mockDrawApi: DrawApi = {
  // A page's drawing starts empty here as a board's does (ids of pages and boards never meet in the mocks).
  document: async ({ id }) => ({ document: documentOf(id) }),
  open: async ({ id }) => ({ document: documentOf(id) }),
  page: async ({ id }) => ({ document: documentOf(id), page: view(id), seq: pageOf(id).seq, elements: [...pageOf(id).elements.values()] }),
  changes: async ({ id }) => ({ seq: pageOf(id).seq, elements: [] }),
  write: async ({ id }, _pageId, body) => {
    const page = pageOf(id);
    for (const element of body.elements) page.elements.set(element.id, element);
    page.seq += 1;
    const board = mockWhiteboards.find((row) => row.id === id);
    if (board) Object.assign(board, { seq: page.seq, elementCount: [...page.elements.values()].filter((element) => !element.isDeleted).length, updatedAt: new Date().toISOString() });
    return { seq: page.seq, wrote: true, accepted: body.elements.map((element) => element.id), superseded: [], refused: [], kept: [] };
  },
  background: async ({ id }, background) => {
    backgrounds.set(id, background);
    return { document: documentOf(id) };
  },
};
