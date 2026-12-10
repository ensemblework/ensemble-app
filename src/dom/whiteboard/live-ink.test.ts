import parity from './live-ink.fixture.json';
import { cursorTransform, cut, inkTransform, labelInk, mayReportPointer, strokeReport, strokeSvgPath, svgPathFromOutline } from './live-ink';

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

test('the canvas reports this person’s pointer only while it is shared, and never a finger moving the board in Look on a phone', () => {
  expect(mayReportPointer({ shareLive: true, phone: false, tool: 'look' })).toBe(true);
  expect(mayReportPointer({ shareLive: true, phone: true, tool: 'draw' })).toBe(true);
  expect(mayReportPointer({ shareLive: true, phone: true, tool: 'look' })).toBe(false);
  expect(mayReportPointer({ shareLive: false, phone: false, tool: 'draw' })).toBe(false);
  expect(mayReportPointer({ phone: false, tool: 'draw' })).toBe(false);
});

test('a stroke is reported from its first point, then only the points since the last report', () => {
  const drawn = (count: number, id = 's', pressure = true) => ({
    id,
    x: 0,
    y: 0,
    points: Array.from({ length: count }, (_, index): [number, number] => [index, 0]),
    pressures: pressure ? Array.from({ length: count }, () => 0.4) : [],
    simulatePressure: !pressure,
    strokeColor: '#1e1e1e',
    strokeWidth: 2,
    opacity: 100,
  });
  expect(strokeReport(drawn(2), null)).toMatchObject({ from: 0, points: [[0, 0], [1, 0]], pressures: [0.4, 0.4] });
  expect(strokeReport(drawn(5), { id: 's', count: 2 })).toMatchObject({ from: 2, points: [[2, 0], [3, 0], [4, 0]], pressures: [0.4, 0.4, 0.4] });
  expect(strokeReport(drawn(5), { id: 's', count: 5 })).toBeNull();
  // Another stroke, or one shorter than what was reported, starts again from its first point.
  expect(strokeReport(drawn(3, 't'), { id: 's', count: 5 })?.from).toBe(0);
  expect(strokeReport(drawn(3), { id: 's', count: 5 })?.from).toBe(0);
  expect(strokeReport(drawn(3, 's', false), null)).toMatchObject({ from: 0, pressures: [], simulatePressure: true });
});

test('a cursor’s name reads in white or near black, whichever contrasts more with the person’s colour', () => {
  expect(labelInk('#7048E8')).toBe('#ffffff');
  expect(labelInk('#2F9E44')).toBe('#1e1e1e');
  expect(labelInk('#E67700')).toBe('#1e1e1e');
  expect(labelInk('#1971c2')).toBe('#ffffff');
  expect(labelInk('not a colour')).toBe('#ffffff');
});
