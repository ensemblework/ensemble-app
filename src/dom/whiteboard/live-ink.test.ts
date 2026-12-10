import parity from './live-ink.fixture.json';
import { cursorTransform, cut, inkTransform, strokeSvgPath, svgPathFromOutline } from './live-ink';

// The same strokes the fixture was made from with the web's code (packages/drawing/src/stroke.ts): a stroke in
// progress looks the same on the phone, on the web, and once it lands on the canvas.
const pen = { points: [[0, 0], [4, 2], [10, 7], [18, 9], [25, 15]] as [number, number][], pressures: [0.3, 0.45, 0.6, 0.5, 0.4], simulatePressure: false, strokeWidth: 2 };
const finger = { points: [[0, 0], [3.3, 1.7], [8.25, 6.125], [14, 8]] as [number, number][], pressures: [], simulatePressure: true, strokeWidth: 1 };
const dot = { points: [] as [number, number][], pressures: [], simulatePressure: false, strokeWidth: 4 };

test('the outline matches the web for a pen with pressure, a finger, an empty stroke, and a finished end', () => {
  expect(strokeSvgPath(pen)).toBe(parity.pen);
  expect(strokeSvgPath(finger)).toBe(parity.finger);
  expect(strokeSvgPath(dot)).toBe(parity.dot);
  expect(strokeSvgPath(pen, true)).toBe(parity.penDone);
});

test('numbers are cut to two decimals as Excalidraw writes them, never rounded', () => {
  expect(cut(1.239)).toBe('1.23');
  expect(cut(-0.0049)).toBe('-0.00');
  expect(cut(12)).toBe('12');
  expect(cut(1e-7)).toBe('1e-7');
  expect(svgPathFromOutline([])).toBe('');
  expect(svgPathFromOutline([[0, 0], [2.555, 1]])).toBe('M 0,0 Q 0,0 1.27,0.5 2.55,1 1.27,0.5 L 0,0 Z');
});

test('strokes follow the scroll and zoom as one layer; a cursor keeps its size and only moves', () => {
  const view = { scrollX: 10, scrollY: -5, zoom: 2 };
  expect(inkTransform(view)).toBe('scale(2) translate(10px, -5px)');
  expect(cursorTransform({ x: 5, y: 5 }, view)).toBe('translate(30px, 0px)');
});
