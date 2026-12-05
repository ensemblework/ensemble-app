import { avatarDots, avatarScenery, parseAvatar, personInitials } from './person-avatar';

describe('personInitials', () => {
  it('reads the first and last words, as Ensemble does', () => {
    expect(personInitials('Akash Sharma')).toBe('AS');
    expect(personInitials('Akash sharma')).toBe('AS');
    expect(personInitials("Mary-Jane O'Neil")).toBe('MO');
    expect(personInitials('Test 3')).toBe('T3');
  });

  it('takes two letters of a one-word name, else the email', () => {
    expect(personInitials('Akash')).toBe('AK');
    expect(personInitials('', 'akash.sharma@example.com')).toBe('AS');
    expect(personInitials(null, 'akash@example.com')).toBe('AK');
    expect(personInitials('', '')).toBe('');
  });
});

describe('parseAvatar', () => {
  it('reads a dots id', () => {
    const parts = parseAvatar('dots.11.teal.garden');
    expect(parts?.character).toBe(11);
    expect(parts?.palette.id).toBe('teal');
    expect(parts?.scenery).toBe('garden');
  });

  it('maps an older portrait id onto a character', () => {
    const parts = parseAvatar('engineer.m.3');
    expect(parts?.character).toBe(3);
    expect(parts?.palette.id).toBe('blue');
    expect(parts?.scenery).toBe('hills');
  });

  it('gives null for no id or one it does not know', () => {
    expect(parseAvatar(null)).toBeNull();
    expect(parseAvatar('')).toBeNull();
    expect(parseAvatar('dots.13.teal.hills')).toBeNull();
    expect(parseAvatar('dots.1.pink.hills')).toBeNull();
    expect(parseAvatar('https://example.com/me.png')).toBeNull();
  });
});

describe('avatar drawing', () => {
  it('has dots for every character and scenery behind it', () => {
    for (let character = 1; character <= 12; character++) {
      expect(avatarDots(character).length).toBeGreaterThan(10);
      expect(avatarScenery(character, 'hills').length).toBeGreaterThan(0);
      expect(avatarScenery(character, 'none')).toHaveLength(0);
    }
  });

  it('keeps every dot and square on the 72-unit canvas', () => {
    for (const dot of avatarDots(9)) {
      expect(dot.x).toBeGreaterThan(0);
      expect(dot.y).toBeLessThan(72);
    }
    for (const pixel of avatarScenery(9, 'grove')) {
      expect(pixel.x).toBeLessThanOrEqual(66);
      expect(pixel.opacity).toBeGreaterThan(0);
    }
  });
});
