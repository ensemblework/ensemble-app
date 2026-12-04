import { blankLook, lookRefusal, PICKER_EYES, PICKER_SHAPES, pickerLook, readLook, sameLook, serverLook } from './nodes-look';

describe('the picker and the server (S4 live)', () => {
  test('the picker offers the designed set', () => {
    expect(PICKER_SHAPES).toEqual(['orb', 'square', 'spark', 'hex', 'leaf', 'compass', 'pebble', 'bloom', 'gumdrop']);
    expect(PICKER_EYES).toEqual(['dot', 'happy', 'sleepy']);
  });

  test('looks go as the picker names them, the colour as #RRGGBB', () => {
    expect(serverLook({ shape: 'gumdrop', color: '#e8a3b5', eyes: 'happy' })).toEqual({ shape: 'gumdrop', color: '#E8A3B5', eyes: 'happy' });
    expect(serverLook({ shape: 'orb', color: '#7FB3D5', eyes: 'sleepy' })).toEqual({ shape: 'orb', color: '#7FB3D5', eyes: 'sleepy' });
    expect(serverLook({ shape: 'orb', color: 'red', eyes: 'dot' }).color).toBe('#7FB3D5');
  });

  test('a refused look is told apart from other refusals', () => {
    expect(lookRefusal(400, 'avatar.shape: Invalid option: expected one of "orb"|"square"')).toMatch(/did not take this look/);
    expect(lookRefusal(400, 'name: Too small; avatar.eyes: Invalid option')).toMatch(/Pick another shape, colour or eyes/);
    expect(lookRefusal(409, 'avatar.shape: Invalid option')).toBeNull();
    expect(lookRefusal(400, 'slug: Use lowercase letters, digits and dashes.')).toBeNull();
  });
});

describe('stored looks in the picker', () => {
  test('legacy names show as what the face draws', () => {
    expect(pickerLook({ shape: 'puff', color: '#E8A3B5', eyes: 'line' })).toEqual({ shape: 'bloom', color: '#E8A3B5', eyes: 'sleepy' });
    expect(pickerLook({ shape: 'capsule', color: '#B39DDB', eyes: 'wide' })).toEqual({ shape: 'pebble', color: '#B39DDB', eyes: 'dot' });
  });

  test('designed values stay as they are', () => {
    expect(pickerLook({ shape: 'gumdrop', color: '#5fb4a2', eyes: 'happy' })).toEqual({ shape: 'gumdrop', color: '#5FB4A2', eyes: 'happy' });
  });

  test('missing or unknown values use the fallback', () => {
    expect(pickerLook({ shape: 'weird', eyes: 'odd' }, { shape: 'hex', color: '#81B29A', eyes: 'dot' })).toEqual({ shape: 'hex', color: '#81B29A', eyes: 'dot' });
    expect(pickerLook(readLook(null))).toEqual({ shape: 'orb', color: '#7FB3D5', eyes: 'dot' });
  });

  test('readLook keeps only strings', () => {
    expect(readLook({ shape: 'orb', color: 3, eyes: 'dot', extra: true })).toEqual({ shape: 'orb', color: undefined, eyes: 'dot' });
    expect(readLook('orb')).toEqual({});
  });

  test('an untouched legacy look counts as the same face, so it is not re-sent', () => {
    expect(sameLook(pickerLook({ shape: 'leaf', color: '#81b29a', eyes: 'line' }), { shape: 'leaf', color: '#81B29A', eyes: 'sleepy' })).toBe(true);
  });

  test('blank looks differ from node to node and come from the picker', () => {
    const looks = [0, 1, 2, 3, 9, 10].map((index) => blankLook(index));
    expect(new Set(looks.map((look) => `${look.shape}${look.color}${look.eyes}`)).size).toBe(looks.length);
    for (const look of looks) {
      expect(PICKER_SHAPES).toContain(look.shape);
      expect(PICKER_EYES).toContain(look.eyes);
    }
  });
});
