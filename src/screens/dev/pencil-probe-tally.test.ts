import { answers, describe, nativeScrollBetween, SCRIBBLE_MS, tally, type ProbeEvent, type ScrollSample } from './pencil-probe-tally';

const penUp = (downAt: number, at: number, layout: 'native' | 'web', extra: Partial<Extract<ProbeEvent, { kind: 'pen-up' }>> = {}): ProbeEvent => ({
  kind: 'pen-up',
  at,
  downAt,
  layout,
  moves: 20,
  coalesced: 80,
  moved: 300,
  ms: at - downAt,
  pressureMin: 0.2,
  pressureMax: 0.7,
  tiltMax: 30,
  webScroll: 0,
  ...extra,
});

test('the native page counts as scrolled by a stroke when it moved from where it was when the pen went down', () => {
  const scrolls: ScrollSample[] = [
    { at: 0, y: 0 },
    { at: 500, y: 200 },
    { at: 1_100, y: 260 },
    { at: 1_300, y: 320 },
  ];
  // The event 180 ms after the pen lifted is the next gesture's; one 100 ms after still counts.
  expect(nativeScrollBetween(scrolls, 1_000, 1_120)).toBe(60);
  expect(nativeScrollBetween(scrolls, 1_000, 1_200)).toBe(120);
  expect(nativeScrollBetween(scrolls, 2_000, 3_000)).toBe(0);
});

test('the four answers: pen events, pen strokes that scrolled, what Scribble typed, finger drags that scrolled', () => {
  const scrolls: ScrollSample[] = [
    { at: 0, y: 0 },
    { at: 1_050, y: 40 },
    { at: 3_050, y: 140 },
  ];
  const events: ProbeEvent[] = [
    { kind: 'touch', at: 990, touchType: 'stylus', force: 0.3, prevented: true },
    { kind: 'pen-down', at: 1_000, layout: 'native', pressure: 0.3, tiltX: 10, tiltY: 20 },
    penUp(1_000, 1_200, 'native'),
    { kind: 'pen-hover', at: 1_500 },
    { kind: 'finger-down', at: 3_000, layout: 'native' },
    { kind: 'finger-up', at: 3_200, downAt: 3_000, layout: 'native', moved: 120, webScroll: 0 },
    // A finger tap is not a drag.
    { kind: 'finger-up', at: 3_500, downAt: 3_450, layout: 'native', moved: 2, webScroll: 0 },
    penUp(4_000, 4_300, 'web', { webScroll: 0, pressureMin: 0.1 }),
    { kind: 'finger-up', at: 5_000, downAt: 4_800, layout: 'web', moved: 200, webScroll: 180 },
    { kind: 'input', at: 4_500, inputType: 'insertText', data: 'hello', blockScribble: false, sincePen: 200 },
    { kind: 'input', at: 9_000, inputType: 'insertText', data: 'typed later', blockScribble: false, sincePen: SCRIBBLE_MS + 1 },
    { kind: 'input', at: 9_100, inputType: 'deleteContentBackward', data: null, blockScribble: true, sincePen: 10 },
  ];
  const summary = tally(events, scrolls);
  expect(summary.pen).toEqual({ strokes: 2, pressureMin: 0.1, pressureMax: 0.7, tilt: true, coalescedPerMove: 4, hover: true, stylusTouches: 1, prevented: 1 });
  expect(summary.penScroll).toEqual({ native: { strokes: 1, scrolled: 1, maxPx: 40 }, web: { strokes: 1, scrolled: 0, maxPx: 0 } });
  expect(summary.fingerScroll).toEqual({ native: { strokes: 1, scrolled: 1, maxPx: 100 }, web: { strokes: 1, scrolled: 1, maxPx: 180 } });
  expect(summary.scribble).toEqual({ blocked: [], open: ['hello'] });
  expect(answers(summary)).toEqual([
    '1. Pen events: 2 strokes, pressure 0.10 to 0.70, tilt yes, 4 coalesced per move, hover yes, stylus touches 1 (1 blocked).',
    '2. Pen strokes that scrolled the page: native scroll 1 of 1 (up to 40 px); web view scroll 0 of 1.',
    '3. Scribble typed: with the stylus blocked nothing; not blocked "hello".',
    '4. Finger drags that scrolled: native scroll 1 of 1 (up to 100 px); web view scroll 1 of 1 (up to 180 px).',
  ]);
});

test('before anything happens the answers say so, and each event has a log line', () => {
  expect(answers(tally([], []))[0]).toBe('1. Pen events: 0 strokes, no pen strokes yet, tilt no, 0 coalesced per move, hover no, stylus touches 0 (0 blocked).');
  expect(answers(tally([], []))[1]).toBe('2. Pen strokes that scrolled the page: native scroll not tried; web view scroll not tried.');
  const at = Date.UTC(2026, 0, 1, 9, 30, 1, 250);
  expect(describe({ kind: 'pen-tap', at, target: 'a link (https://example.com)' })).toBe('09:30:01.250 pen tap on a link (https://example.com)');
  expect(describe({ kind: 'touch', at, touchType: 'stylus', force: 0.5, prevented: true })).toBe('09:30:01.250 touch stylus force 0.50 (blocked)');
  expect(describe(penUp(at - 300, at, 'web', { webScroll: 12 }))).toBe('09:30:01.250 pen up: 20 moves (80 coalesced), 300 px in 300 ms, pressure 0.20-0.70, page scrolled 12 px');
});
