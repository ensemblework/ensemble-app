import { FACE_COLORS, FACE_EYES, FACE_SHAPES, computePose, faceFromStatus, normalizeFace, prepareFace, shapeOf, tonesOf } from './node-face-model';

test('picker shapes include gumdrop and the flat spark', () => {
  expect(FACE_SHAPES).toEqual(['orb', 'square', 'spark', 'hex', 'leaf', 'compass', 'pebble', 'bloom', 'gumdrop']);
  expect(shapeOf('gumdrop').shader).toBe(5);
  expect(shapeOf('spark').solid).toBe(false);
  expect(shapeOf('bloom').shader).toBe(4);
});

test('legacy stored looks draw as the S4 fallbacks', () => {
  expect(normalizeFace({ shape: 'puff' }).shape).toBe('bloom');
  expect(normalizeFace({ shape: 'capsule' }).shape).toBe('pebble');
  expect(normalizeFace({ shape: 'Puff' }).shape).toBe('bloom');
  expect(normalizeFace({ eyes: 'line' }).eyes).toBe('sleepy');
  expect(normalizeFace({ eyes: 'wide' }).eyes).toBe('dot');
  expect(normalizeFace({ eyes: 'star' }).eyes).toBe('dot');
  expect(normalizeFace({ eyes: 'soft' }).eyes).toBe('dot');
  expect(normalizeFace({ shape: 'nope', eyes: 'nope' })).toMatchObject({ shape: 'orb', eyes: 'dot' });
});

test('any #RRGGBB is kept and a bad colour falls back to gold', () => {
  expect(normalizeFace({ color: '#112233' }).color).toBe('#112233');
  expect(normalizeFace({ color: 'abcdef' }).color).toBe('#abcdef');
  expect(normalizeFace({ color: 'gold' }).color).toBe('#D7B56F');
  expect(FACE_COLORS).toHaveLength(8);
  expect(FACE_EYES).toEqual(['dot', 'happy', 'sleepy']);
});

test('live status picks thinking, working, error and sleeping', () => {
  expect(faceFromStatus({ attention: true }).state).toBe('error');
  expect(faceFromStatus({ resting: true }).state).toBe('sleeping');
  expect(faceFromStatus({ thinking: true, workZone: 'chat' }).state).toBe('working');
  expect(faceFromStatus({ thinking: true }).state).toBe('thinking');
  expect(faceFromStatus().state).toBe('idle');
});

test('a dark colour gets light eyes and idle at 0.4s is not mid-blink', () => {
  expect(tonesOf('#112233').eyes[0]).toBeGreaterThan(200);
  expect(tonesOf('#F2CC8F').eyes[0]).toBeLessThan(40);
  const pose = computePose(
    { phase: 0, lookX: null, lookY: null, ox: 0, oy: 0, loopPress: false, pressStart: -10, pressUntil: -10, lockPress: null, role: 'cell' },
    normalizeFace({ shape: 'gumdrop', eyes: 'dot', state: 'idle' }),
    { time: 0.4, intensity: 0.7, pressWhich: 'c2' },
  );
  expect(pose.eye).toBe('dot');
  expect(prepareFace({ eyes: 'line', time: 0 }).look.eyes).toBe('sleepy');
  expect(prepareFace({ shape: 'puff', time: 0 }).look.shape).toBe('bloom');
});
