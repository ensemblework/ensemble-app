import { blankLook, pickerEyes, pickerLook, pickerShapes, readLook, sameLook, serverLook } from './nodes-look';

describe('S4: the picker offers only looks the server takes', () => {
  test('today: eight shapes (no gumdrop), dot and sleepy eyes', () => {
    expect(pickerShapes(false)).toEqual(['orb', 'square', 'spark', 'hex', 'leaf', 'compass', 'pebble', 'bloom']);
    expect(pickerEyes(false)).toEqual(['dot', 'sleepy']);
  });

  test('with ensemblework/ensemble#496: nine shapes and three eye styles', () => {
    expect(pickerShapes(true)).toContain('gumdrop');
    expect(pickerShapes(true)).toHaveLength(9);
    expect(pickerEyes(true)).toEqual(['dot', 'happy', 'sleepy']);
  });

  test('sleepy is sent as line, which the face draws as sleepy', () => {
    expect(serverLook({ shape: 'orb', color: '#7fb3d5', eyes: 'sleepy' }, false)).toEqual({ shape: 'orb', color: '#7FB3D5', eyes: 'line' });
    expect(serverLook({ shape: 'orb', color: '#7FB3D5', eyes: 'sleepy' }, true)).toEqual({ shape: 'orb', color: '#7FB3D5', eyes: 'sleepy' });
  });

  test('never sends a value the server refuses', () => {
    const accepted = { shapes: ['orb', 'square', 'spark', 'hex', 'leaf', 'compass', 'pebble', 'bloom'], eyes: ['dot', 'line', 'wide'] };
    for (const shape of [...pickerShapes(true), 'puff', 'weird']) {
      for (const eyes of ['dot', 'happy', 'sleepy', 'line', 'odd']) {
        const sent = serverLook({ shape: shape as never, color: '#E07A5F', eyes: eyes as never }, false);
        expect(accepted.shapes).toContain(sent.shape);
        expect(accepted.eyes).toContain(sent.eyes);
        expect(sent.color).toMatch(/^#[0-9A-F]{6}$/);
      }
    }
  });

  test('a bad colour falls back to blue', () => {
    expect(serverLook({ shape: 'orb', color: 'red', eyes: 'dot' }, false).color).toBe('#7FB3D5');
  });
});

describe('stored looks in the picker', () => {
  test('legacy names show as what the face draws', () => {
    expect(pickerLook({ shape: 'puff', color: '#E8A3B5', eyes: 'line' }, undefined, false)).toEqual({ shape: 'bloom', color: '#E8A3B5', eyes: 'sleepy' });
    expect(pickerLook({ shape: 'capsule', color: '#B39DDB', eyes: 'wide' }, undefined, false)).toEqual({ shape: 'pebble', color: '#B39DDB', eyes: 'dot' });
  });

  test('values the picker cannot offer yet become the nearest it can', () => {
    expect(pickerLook({ shape: 'gumdrop', color: '#5FB4A2', eyes: 'happy' }, undefined, false)).toEqual({ shape: 'pebble', color: '#5FB4A2', eyes: 'dot' });
    expect(pickerLook({ shape: 'gumdrop', color: '#5FB4A2', eyes: 'happy' }, undefined, true)).toEqual({ shape: 'gumdrop', color: '#5FB4A2', eyes: 'happy' });
  });

  test('missing or unknown values use the fallback', () => {
    expect(pickerLook({}, { shape: 'hex', color: '#81B29A', eyes: 'dot' }, false)).toEqual({ shape: 'hex', color: '#81B29A', eyes: 'dot' });
    expect(pickerLook(readLook(null))).toEqual({ shape: 'orb', color: '#7FB3D5', eyes: 'dot' });
  });

  test('readLook keeps only strings', () => {
    expect(readLook({ shape: 'orb', color: 3, eyes: 'dot', extra: true })).toEqual({ shape: 'orb', color: undefined, eyes: 'dot' });
    expect(readLook('orb')).toEqual({});
  });

  test('a stored look read back and sent again is the same face', () => {
    const stored = { shape: 'leaf', color: '#81b29a', eyes: 'line' };
    const shown = pickerLook(stored, undefined, false);
    expect(serverLook(shown, false)).toEqual({ shape: 'leaf', color: '#81B29A', eyes: 'line' });
    expect(sameLook(shown, { shape: 'leaf', color: '#81B29A', eyes: 'sleepy' })).toBe(true);
  });

  test('blank looks differ from node to node and stay within the picker', () => {
    const looks = [0, 1, 2, 3, 8, 9].map((index) => blankLook(index, false));
    expect(new Set(looks.map((look) => `${look.shape}${look.color}${look.eyes}`)).size).toBe(looks.length);
    for (const look of looks) {
      expect(pickerShapes(false)).toContain(look.shape);
      expect(pickerEyes(false)).toContain(look.eyes);
    }
  });
});
