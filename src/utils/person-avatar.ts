/**
 * A person's picture avatar and initials, the same as Ensemble draws them.
 *
 * Ported from `packages/shared-types/src/avatars.ts` and
 * `apps/hub-web/components/avatars/pixel-art.ts` in ensemblework/ensemble: an
 * avatar id is `dots.<character>.<palette>.<scenery>` (older accounts keep a
 * `role.gender.n[.colour]` id that maps onto the same characters). No id, or
 * one this app does not know: initials, by Ensemble's rule ("Akash Sharma" →
 * AS). The colours are the avatars' own, not app tokens: they must match the web.
 */

type Character = { id: number; rows: readonly string[]; voids: readonly (readonly [number, number, number, number])[] };

const CHARACTERS: readonly Character[] = [
  { id: 1, rows: ['...xx...', '...xo...', '..xxxx..', '.x.xx.x.', '...oo...', '..x..x..', '..x..x..', '.ax..xx.'], voids: [[3, 5, 2, 3]] },
  { id: 2, rows: ['..xx....', '..xo....', '..x.....', '.xxoxa..', '.xo..oo.', '..xx....', '...xx...', '....xx..'], voids: [] },
  { id: 3, rows: ['.....xx.', '.....xo.', '...xxx..', '..xox.x.', '.x.xx...', '..x..x..', '.x....x.', 'ax....xx'], voids: [[3, 5, 2, 3]] },
  { id: 4, rows: ['x...xx..', '.x..xo..', '..xxx...', '...ox.xa', '...xx...', '..x.x...', '.xx..x..', '......x.'], voids: [[3, 5, 1, 3]] },
  { id: 5, rows: ['......xa', '...xx.x.', '...xox..', '..xxx...', '.x.ox...', '...xx...', '..x..x..', '.xx..xx.'], voids: [[3, 6, 2, 2]] },
  { id: 6, rows: ['...a....', '..xxxx..', '..x..x..', '...xx...', '.xxooxx.', '...xx...', '..x..x..', '..xx.xx.'], voids: [[3, 2, 2, 1], [4, 6, 1, 2]] },
  { id: 7, rows: ['..xxxx..', '.xx..xx.', '..xooa..', '...xx...', '..xox...', '.x.xx.x.', '...xx...', '..x..x..'], voids: [[3, 1, 2, 1], [3, 7, 2, 1]] },
  { id: 8, rows: ['...xx...', '..xxxx..', '..xooa..', '...xx...', '.xx..xx.', '..xxxx..', '..x..x..', '.xx..xx.'], voids: [[3, 4, 2, 1], [3, 6, 2, 2]] },
  { id: 9, rows: ['........', '..xxx...', '.xxooxx.', '.xxooxxx', '.x...x.x', '.x...x.x', '.xx..x.a', '.....xx.'], voids: [[2, 4, 3, 2], [3, 6, 2, 2], [6, 4, 1, 3]] },
  { id: 10, rows: ['........', '.....xx.', 'x...xooa', '.xxxxxx.', '..xxxxx.', '..x..x..', '..x..x..', '.xx..xx.'], voids: [[3, 5, 2, 3]] },
  { id: 11, rows: ['..x..x..', '..xxxx..', '..xoox..', '...xx...', '..xxx...', '..xoox.x', '..xxxx.x', '..xx.xa.'], voids: [[4, 7, 1, 1], [6, 5, 1, 2]] },
  { id: 12, rows: ['........', '..x.....', '..xx.xx.', '...xxoxa', '..xxoxx.', '.xxxx...', 'xx.x....', '...x....'], voids: [] },
];

export type AvatarPalette = { id: string; paper: string; ink: string; related: string; accent: string };

const PALETTES: readonly AvatarPalette[] = [
  { id: 'apricot', paper: '#F5F1E8', ink: '#9F4F1F', related: '#BC7D3F', accent: '#BD3D78' },
  { id: 'terracotta', paper: '#F5F1E8', ink: '#954529', related: '#B46E4A', accent: '#D53F51' },
  { id: 'lilac', paper: '#F5F1E8', ink: '#68428D', related: '#9577AE', accent: '#C57828' },
  { id: 'blue', paper: '#F5F1E8', ink: '#2E608F', related: '#5F8FB5', accent: '#B37B1C' },
  { id: 'moss', paper: '#F5F1E8', ink: '#50692F', related: '#7D9155', accent: '#B4436D' },
  { id: 'teal', paper: '#F5F1E8', ink: '#21645E', related: '#4F9284', accent: '#C7663C' },
];

type Scenery = 'hills' | 'grove' | 'garden' | 'valley' | 'none';
const SCENERIES: readonly Scenery[] = ['hills', 'grove', 'garden', 'valley', 'none'];

export type AvatarParts = { character: number; palette: AvatarPalette; scenery: Scenery };

const LEGACY_COLORS: Record<string, string> = { sky: 'blue', mint: 'teal', peach: 'apricot', rose: 'lilac', slate: 'blue' };
const LEGACY_ROLES: Record<string, string> = { engineer: 'sky', lawyer: 'slate', teacher: 'peach', student: 'sky', manager: 'mint', vibe: 'rose' };

const has = (record: Record<string, string>, key: string) => Object.prototype.hasOwnProperty.call(record, key);

/** Parsed once per id, so the same id gives the same object (a memoised drawing stays put). */
const PARSED = new Map<string, AvatarParts | null>();

/** The avatar an id names, or null for no picture (then initials). */
export function parseAvatar(id: string | null | undefined): AvatarParts | null {
  if (!id) return null;
  if (PARSED.has(id)) return PARSED.get(id)!;
  const parts = parse(id);
  PARSED.set(id, parts);
  return parts;
}

function parse(id: string): AvatarParts | null {
  const parts = id.split('.');
  if (parts[0] === 'dots') {
    const [, raw, palette, scenery] = parts;
    if (parts.length !== 4 || !/^(?:[1-9]|1[0-2])$/.test(raw ?? '')) return null;
    const found = PALETTES.find((row) => row.id === palette);
    if (!found || !SCENERIES.includes(scenery as Scenery)) return null;
    return { character: Number(raw), palette: found, scenery: scenery as Scenery };
  }
  const [role, gender, raw, background] = parts;
  if (parts.length < 3 || parts.length > 4 || !role || !has(LEGACY_ROLES, role)) return null;
  if (!['f', 'm', 'n'].includes(gender ?? '') || !/^\d+$/.test(raw ?? '')) return null;
  const number = Number(raw);
  if (!Number.isInteger(number) || number < 1 || number > 10) return null;
  if (background !== undefined && !has(LEGACY_COLORS, background)) return null;
  const palette = PALETTES.find((row) => row.id === LEGACY_COLORS[background ?? LEGACY_ROLES[role]!]);
  return palette ? { character: number, palette, scenery: 'hills' } : null;
}

/** Unicode classes where the engine has them; otherwise a close enough test (any cased letter, digit or non-Latin script). */
function unicodeClass(source: string): RegExp | null {
  try {
    return new RegExp(source, 'u');
  } catch {
    return null;
  }
}
const LETTER = unicodeClass('^\\p{L}$');
const LETTER_OR_DIGIT = unicodeClass('^[\\p{L}\\p{N}]$');

function isLetter(char: string): boolean {
  if (LETTER) return LETTER.test(char);
  return char.toLowerCase() !== char.toUpperCase() || char.codePointAt(0)! > 0x2e7f;
}

function isLetterOrDigit(char: string): boolean {
  if (LETTER_OR_DIGIT) return LETTER_OR_DIGIT.test(char);
  return /^[0-9]$/.test(char) || isLetter(char);
}

function nfc(text: string): string {
  try {
    return text.normalize('NFC');
  } catch {
    return text;
  }
}

/** Each word's letters and digits: "Mary-Jane O'Neil" reads as MaryJane, ONeil. Code points, so an accent is never split. */
function nameWords(text: string): string[][] {
  return nfc(text)
    .trim()
    .split(/\s+/)
    .map((word) => Array.from(word).filter(isLetterOrDigit))
    .filter((chars) => chars.length > 0);
}

/**
 * Initials for a person without a picture, as Ensemble reads them everywhere:
 * the first letter of the first and last words ("Akash Sharma" → AS), the first
 * two letters of a one-word name, else from the email's local part.
 */
export function personInitials(name?: string | null, email?: string | null): string {
  const words = nameWords(name ?? '');
  if (words.length >= 2) return `${words[0]![0]}${words[words.length - 1]![0]}`.toUpperCase();
  if (words.length === 1) return words[0]!.slice(0, 2).join('').toUpperCase();
  const local = ((email ?? '').split('@')[0] ?? '').split('+')[0]!.replace(/[._-]+/g, ' ');
  const parts = nameWords(local).filter((chars) => chars.some(isLetter));
  if (parts.length >= 2) return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
  return (parts[0] ?? []).slice(0, 2).join('').toUpperCase();
}

/** A dot of the character, on a 72-unit canvas: ink (x), related (o) or accent (a). */
export type AvatarDot = { x: number; y: number; tone: 'x' | 'o' | 'a' };
/** A 6-unit square of the scenery behind the character. */
export type SceneryPixel = { x: number; y: number; related: boolean; opacity: number };

const DOTS = new Map(
  CHARACTERS.map((character) => [
    character.id,
    character.rows.flatMap((row, y) => [...row].flatMap((tone, x) => (tone === '.' ? [] : [{ x: 15 + x * 6, y: 15 + y * 6, tone: tone as AvatarDot['tone'] }]))),
  ]),
);

export function avatarDots(character: number): readonly AvatarDot[] {
  return DOTS.get(character) ?? [];
}

function makeScenery(character: Character, scenery: Scenery): SceneryPixel[] {
  if (scenery === 'none') return [];
  const cells = new Map<string, { x: number; y: number; related: boolean; amount: number }>();
  const tile = (x: number, y: number, related = false, amount = 1) => {
    if (x >= 0 && x < 12 && y >= 0 && y < 12) cells.set(`${x}:${y}`, { x, y, related, amount });
  };
  const ground = () => {
    for (let x = 0; x < 12; x++) tile(x, 11, true, 1.08);
  };
  if (scenery === 'grove') {
    for (const [cx, top] of [
      [1, 2],
      [10, 0],
    ] as const) {
      tile(cx, top, true, 0.75);
      for (let dx = -1; dx <= 1; dx++) tile(cx + dx, top + 1, true, 0.8);
      for (let dx = -2; dx <= 2; dx++) {
        tile(cx + dx, top + 2, true, 0.9);
        tile(cx + dx, top + 3, true, 0.95);
      }
      for (let y = top + 4; y < 11; y++) tile(cx, y, false, 0.7);
    }
    ground();
  } else if (scenery === 'garden') {
    for (const [x, top] of [
      [1, 5],
      [10, 4],
    ] as const) {
      for (let y = top; y < 11; y++) tile(x, y, false, 0.75);
      for (const [a, b] of [
        [x - 1, top],
        [x + 1, top - 1],
        [x - 1, top + 2],
        [x + 1, top + 3],
        [x, top - 2],
      ] as const)
        tile(a, b, true, 0.95);
    }
    for (const [x, y] of [
      [4, 10],
      [5, 9],
      [5, 10],
      [6, 10],
      [8, 10],
      [8, 9],
      [7, 8],
    ] as const)
      tile(x, y, true, 0.6);
    ground();
  } else {
    const ridge = scenery === 'hills' ? [8, 7, 6, 5, 4, 3, 4, 5, 6, 5, 6, 7] : [3, 4, 5, 6, 8, 9, 9, 8, 6, 5, 4, 3];
    ridge.forEach((start, x) => {
      for (let y = start; y < 12; y++) tile(x, y, false, 0.6);
    });
    const near = scenery === 'hills' ? [11, 10, 9, 9, 10, 10, 9, 8, 8, 9, 10, 11] : [9, 10, 10, 11, 11, 11, 11, 11, 11, 10, 10, 9];
    near.forEach((start, x) => {
      for (let y = start; y < 12; y++) tile(x, y, true, 1.05);
    });
    for (const [x, y] of [
      [0, 2],
      [1, 1],
      [1, 2],
      [2, 2],
      [9, 1],
      [10, 1],
      [10, 2],
      [11, 2],
    ] as const)
      tile(x, y, true, 0.4);
  }
  const dots = avatarDots(character.id);
  return [...cells.values()].flatMap(({ x, y, related, amount }) => {
    const cx = x * 6 + 3;
    const cy = y * 6 + 3;
    if (character.voids.some(([col, row, width, height]) => cx >= 12 + col * 6 && cx < 12 + (col + width) * 6 && cy >= 12 + row * 6 && cy < 12 + (row + height) * 6)) return [];
    const near = dots.some((dot) => Math.hypot(dot.x - cx, dot.y - cy) < 4.4);
    return [{ x: x * 6, y: y * 6, related, opacity: Number((0.24 * amount * (near ? 0.4 : 1)).toFixed(3)) }];
  });
}

const SCENERY_CACHE = new Map<string, readonly SceneryPixel[]>();

/** The scenery squares behind a character, worked out once per pair. */
export function avatarScenery(character: number, scenery: Scenery): readonly SceneryPixel[] {
  const key = `${character}:${scenery}`;
  const cached = SCENERY_CACHE.get(key);
  if (cached) return cached;
  const found = CHARACTERS.find((row) => row.id === character);
  const pixels = found ? makeScenery(found, scenery) : [];
  SCENERY_CACHE.set(key, pixels);
  return pixels;
}
