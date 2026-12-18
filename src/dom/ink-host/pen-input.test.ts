import { attachLiveColour, fingerDrawsFor, PALM_AFTER_PEN_MS, PALM_SIZE_PX, palmSized, PEN_LOST_MS, PenWatch, refuseTouch, refuseTouches } from './pen-input';

test('a finger draws only in Draw, and with Pencil only off once a pen was seen', () => {
  // Before any pen: Draw lets a finger draw, whatever Pencil only says.
  expect(fingerDrawsFor({ pencilOnly: true, penSeen: false, draw: true })).toBe(true);
  expect(fingerDrawsFor({ pencilOnly: true, penSeen: false, draw: false })).toBe(false);
  // A pen seen: Pencil only keeps the finger for scrolling, in Draw too.
  expect(fingerDrawsFor({ pencilOnly: true, penSeen: true, draw: true })).toBe(false);
  expect(fingerDrawsFor({ pencilOnly: false, penSeen: true, draw: true })).toBe(true);
  expect(fingerDrawsFor({ pencilOnly: false, penSeen: true, draw: false })).toBe(false);
});

test('a contact as big as a palm is a palm', () => {
  expect(palmSized(undefined, undefined)).toBe(false);
  expect(palmSized(20, 24)).toBe(false);
  expect(palmSized(PALM_SIZE_PX, 10)).toBe(true);
});

test('touches are refused while a pen writes and just after it lifts', () => {
  const watch = new PenWatch();
  const touch = (timeStamp: number, size = 20) => refuseTouch(watch, { pointerType: 'touch', width: size, height: size, timeStamp });
  expect(touch(0)).toBe(false);
  watch.pen({ type: 'pointerdown', pointerId: 1, timeStamp: 100 });
  expect(touch(150)).toBe(true);
  watch.pen({ type: 'pointerup', pointerId: 1, timeStamp: 200 });
  expect(touch(200 + PALM_AFTER_PEN_MS - 1)).toBe(true);
  expect(touch(200 + PALM_AFTER_PEN_MS + 1)).toBe(false);
  // A palm is refused at any time; a pen's own events never are.
  expect(touch(5000, PALM_SIZE_PX + 10)).toBe(true);
  expect(refuseTouch(watch, { pointerType: 'pen', timeStamp: 5000 })).toBe(false);
});

test('a pen whose lift was lost stops guarding', () => {
  const watch = new PenWatch();
  watch.pen({ type: 'pointerdown', pointerId: 1, timeStamp: 0 });
  expect(watch.guarding(PEN_LOST_MS - 1)).toBe(true);
  expect(watch.guarding(PEN_LOST_MS + 1)).toBe(false);
});

test("a pen's own touches pass: a Pencil's by type, an S Pen's by place", () => {
  const watch = new PenWatch();
  watch.pen({ type: 'pointerdown', pointerId: 1, timeStamp: 0, clientX: 100, clientY: 100 });
  expect(refuseTouches(watch, [{ touchType: 'stylus' }], 10)).toBe(false);
  expect(refuseTouches(watch, [{ clientX: 103, clientY: 98 }], 10)).toBe(false);
  // A hand elsewhere on the screen while the pen writes is refused.
  expect(refuseTouches(watch, [{ clientX: 400, clientY: 500 }], 10)).toBe(true);
  // Long after the pen: a fingertip passes, a palm does not.
  const later = new PenWatch();
  expect(refuseTouches(later, [{ radiusX: 8, radiusY: 8 }], 10)).toBe(false);
  expect(refuseTouches(later, [{ radiusX: PALM_SIZE_PX, radiusY: 8 }], 10)).toBe(true);
});

test('the stroke in progress keeps the colour it was given in its own style', async () => {
  // A stand-in for the live path and MutationObserver (the tests run without a browser).
  const styles = new Map<string, string>();
  const attrs = new Map<string, string>();
  const path = {
    classList: { contains: (name: string) => name === 'ink-live' },
    getAttribute: (name: string) => attrs.get(name) ?? null,
    style: { setProperty: (name: string, value: string) => styles.set(name, value), removeProperty: (name: string) => styles.delete(name) },
  };
  let notify: ((records: { target: unknown }[]) => void) | null = null;
  const original = (globalThis as { MutationObserver?: unknown }).MutationObserver;
  (globalThis as { MutationObserver?: unknown }).MutationObserver = class {
    constructor(callback: (records: { target: unknown }[]) => void) {
      notify = callback;
    }
    observe() {}
    disconnect() {
      notify = null;
    }
  };
  try {
    const detach = attachLiveColour({} as Node);
    attrs.set('fill', '#4dabf7');
    notify!([{ target: path }]);
    expect(styles.get('fill')).toBe('#4dabf7');
    expect(styles.has('fill-opacity')).toBe(false);
    attrs.set('fill', '#ffd43b');
    attrs.set('fill-opacity', '0.3');
    notify!([{ target: path }]);
    expect(styles.get('fill')).toBe('#ffd43b');
    expect(styles.get('fill-opacity')).toBe('0.3');
    detach();
    expect(notify).toBeNull();
  } finally {
    (globalThis as { MutationObserver?: unknown }).MutationObserver = original;
  }
});
