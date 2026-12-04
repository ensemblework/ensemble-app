import { blankLook, lookRefusal, needsNewLooks, pickerEyes, pickerLook, pickerShapes, readLook, sameLook, SERVER_TAKES_NEW_LOOKS, serverLook } from './nodes-look';

describe('S4: picker and server', () => {
  test('the picker offers the full set (gumdrop, happy, sleepy)', () => {
    expect(SERVER_TAKES_NEW_LOOKS).toBe(true);
    expect(pickerShapes()).toHaveLength(9);
    expect(pickerShapes()).toContain('gumdrop');
    expect(pickerEyes()).toEqual(['dot', 'happy', 'sleepy']);
  });

  test('switched off (if #496 does not land): eight shapes, dot and sleepy', () => {
    expect(pickerShapes(false)).toEqual(['orb', 'square', 'spark', 'hex', 'leaf', 'compass', 'pebble', 'bloom']);
    expect(pickerEyes(false)).toEqual(['dot', 'sleepy']);
  });

  test('sleepy is always sent as line, which every server takes and draws as sleepy', () => {
    expect(serverLook({ shape: 'orb', color: '#7fb3d5', eyes: 'sleepy' })).toEqual({ shape: 'orb', color: '#7FB3D5', eyes: 'line' });
    expect(serverLook({ shape: 'orb', color: '#7FB3D5', eyes: 'sleepy' }, false)).toEqual({ shape: 'orb', color: '#7FB3D5', eyes: 'line' });
  });

  test('gumdrop and happy go as they are, and are the only values that need #496', () => {
    expect(serverLook({ shape: 'gumdrop', color: '#E8A3B5', eyes: 'happy' })).toEqual({ shape: 'gumdrop', color: '#E8A3B5', eyes: 'happy' });
    expect(needsNewLooks({ shape: 'gumdrop', color: '#E8A3B5', eyes: 'dot' })).toBe(true);
    expect(needsNewLooks({ shape: 'orb', color: '#E8A3B5', eyes: 'happy' })).toBe(true);
    expect(needsNewLooks({ shape: 'bloom', color: '#E8A3B5', eyes: 'sleepy' })).toBe(false);
  });

  test('switched off, nothing today\'s server refuses is ever sent', () => {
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

  test('every look a template or a stored node has goes back in names today\'s server takes', () => {
    const accepted = ['dot', 'line', 'wide'];
    for (const eyes of ['dot', 'line', 'wide', 'star', 'soft']) {
      expect(accepted).toContain(serverLook(pickerLook({ shape: 'compass', color: '#D7B56F', eyes })).eyes);
    }
  });

  test('a refused look is told apart from other refusals', () => {
    const zod = 'avatar.shape: Invalid option: expected one of "orb"|"square"|"spark"|"hex"|"leaf"|"compass"|"pebble"|"bloom"';
    expect(lookRefusal(400, zod)).toMatch(/does not take this look yet/);
    expect(lookRefusal(400, 'name: Too small; avatar.eyes: Invalid option')).toMatch(/gumdrop shape and happy eyes/);
    expect(lookRefusal(409, zod)).toBeNull();
    expect(lookRefusal(400, 'slug: Use lowercase letters, digits and dashes.')).toBeNull();
  });

  test('a bad colour falls back to blue', () => {
    expect(serverLook({ shape: 'orb', color: 'red', eyes: 'dot' }).color).toBe('#7FB3D5');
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

  test('blank looks differ from node to node and never need #496', () => {
    const looks = [0, 1, 2, 3, 8, 9].map((index) => blankLook(index));
    for (const look of looks) expect(needsNewLooks(look)).toBe(false);
    expect(new Set(looks.map((look) => `${look.shape}${look.color}${look.eyes}`)).size).toBe(looks.length);
    for (const look of looks) {
      expect(pickerShapes(false)).toContain(look.shape);
      expect(pickerEyes(false)).toContain(look.eyes);
    }
  });
});
