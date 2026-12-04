import {
  FACE_COLORS,
  FACE_EYES,
  FACE_SHAPES,
  LEGACY_EYES,
  LEGACY_SHAPE,
  type NodeAppearance,
  type NodeEyes,
  type NodeShape,
} from '@/components/node-face-model';

/**
 * A node's look (its `avatar`), between the face picker and the hub API.
 *
 * Server change S4 (docs/SYSTEM_DESIGN.md section 13). `POST` and `PATCH
 * /api/node/nodes` on ensemblework/ensemble `main` accept:
 * - shape: orb, square, spark, hex, leaf, compass, pebble, bloom (no gumdrop)
 * - eyes: dot, line, wide (no happy or sleepy)
 * - colour: any `#RRGGBB`
 * ensemblework/ensemble#496 adds gumdrop, happy and sleepy (and the legacy
 * names). Until it is live the picker offers only what the server takes:
 * eight shapes, eyes dot and sleepy, and sleepy is sent as `line`, which the
 * face draws as sleepy. Set `SERVER_TAKES_NEW_LOOKS` to true once #496 runs
 * in production.
 */
export const SERVER_TAKES_NEW_LOOKS = false;

/** A stored look as the API sends it. Any field may be missing or a legacy name. */
export type NodeLook = { shape?: string; color?: string; eyes?: string };

/** What the server takes today, and what it will take with #496. */
const OLD_SHAPES: readonly string[] = ['orb', 'square', 'spark', 'hex', 'leaf', 'compass', 'pebble', 'bloom'];

const HEX = /^#[0-9a-f]{6}$/i;

export function pickerShapes(takesNewLooks = SERVER_TAKES_NEW_LOOKS): readonly NodeShape[] {
  return takesNewLooks ? FACE_SHAPES : FACE_SHAPES.filter((shape) => OLD_SHAPES.includes(shape));
}

export function pickerEyes(takesNewLooks = SERVER_TAKES_NEW_LOOKS): readonly NodeEyes[] {
  return takesNewLooks ? FACE_EYES : FACE_EYES.filter((eyes) => eyes !== 'happy');
}

export const PICKER_COLORS: readonly string[] = FACE_COLORS;

/** Colour names for VoiceOver, in the picker's order. */
export const COLOR_NAMES: Readonly<Record<string, string>> = {
  '#D7B56F': 'Gold',
  '#7FB3D5': 'Blue',
  '#E07A5F': 'Coral',
  '#81B29A': 'Sage',
  '#B39DDB': 'Lavender',
  '#F2CC8F': 'Sand',
  '#5FB4A2': 'Teal',
  '#E8A3B5': 'Pink',
};

/** Read whatever the API sent as an `avatar` (an object, `{}`, null) into a look. */
export function readLook(value: unknown): NodeLook {
  if (!value || typeof value !== 'object') return {};
  const raw = value as Record<string, unknown>;
  const text = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string) : undefined);
  return { shape: text('shape'), color: text('color'), eyes: text('eyes') };
}

/**
 * A stored look as the picker shows it: legacy names become what the face
 * draws (`line` is sleepy, `wide` is dot, `puff` is bloom), unknown values
 * become the fallback, and a value the picker cannot offer yet becomes the
 * nearest one it can.
 */
export function pickerLook(look: NodeLook | null | undefined, fallback: NodeAppearance = { shape: 'orb', color: '#7FB3D5', eyes: 'dot' }, takesNewLooks = SERVER_TAKES_NEW_LOOKS): NodeAppearance {
  const shapes = pickerShapes(takesNewLooks);
  const eyesList = pickerEyes(takesNewLooks);
  const rawShape = look?.shape ? (LEGACY_SHAPE[look.shape] ?? look.shape) : undefined;
  const rawEyes = look?.eyes ? (LEGACY_EYES[look.eyes] ?? look.eyes) : undefined;
  const shape = shapes.find((value) => value === rawShape) ?? (rawShape === 'gumdrop' ? 'pebble' : fallback.shape);
  const eyes = eyesList.find((value) => value === rawEyes) ?? (rawEyes === 'happy' ? 'dot' : fallback.eyes);
  const color = look?.color && HEX.test(look.color) ? look.color.toUpperCase() : fallback.color;
  return { shape, eyes, color };
}

/** The `avatar` to send: the server's names for what the picker shows. Never a value the server refuses. */
export function serverLook(look: NodeAppearance, takesNewLooks = SERVER_TAKES_NEW_LOOKS): { shape: string; color: string; eyes: string } {
  const color = HEX.test(look.color) ? look.color.toUpperCase() : '#7FB3D5';
  if (takesNewLooks) return { shape: look.shape, color, eyes: look.eyes };
  const shape = OLD_SHAPES.includes(look.shape) ? look.shape : look.shape === 'gumdrop' ? 'pebble' : 'orb';
  const eyes = look.eyes === 'sleepy' ? 'line' : 'dot';
  return { shape, color, eyes };
}

/** Two looks draw the same face. */
export function sameLook(a: NodeAppearance, b: NodeAppearance): boolean {
  return a.shape === b.shape && a.eyes === b.eyes && a.color.toUpperCase() === b.color.toUpperCase();
}

/** A look for a node made from scratch, different for each `index`, from what the picker offers. */
export function blankLook(index: number, takesNewLooks = SERVER_TAKES_NEW_LOOKS): NodeAppearance {
  const shapes = pickerShapes(takesNewLooks);
  const eyes = pickerEyes(takesNewLooks);
  const n = Math.max(0, Math.floor(index));
  return {
    shape: shapes[n % shapes.length]!,
    color: PICKER_COLORS[n % PICKER_COLORS.length]!,
    eyes: eyes[Math.floor(n / shapes.length) % eyes.length]!,
  };
}
