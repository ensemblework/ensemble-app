import { FACE_COLORS, FACE_EYES, FACE_SHAPES, LEGACY_EYES, LEGACY_SHAPE, type NodeAppearance, type NodeEyes, type NodeShape } from '@/components/node-face-model';

/**
 * A node's look (its `avatar`), between the face picker and the hub API.
 *
 * `POST` and `PATCH /api/node/nodes` accept the picker's full set (server
 * change S4, ensemblework/ensemble#496): shapes orb, square, spark, hex,
 * leaf, compass, pebble, bloom and gumdrop; eyes dot, happy and sleepy; any
 * `#RRGGBB`. They also keep the legacy names older nodes have (`puff`,
 * `capsule`, `line`, `wide`, `star`, `soft`), which the face draws as their
 * fallbacks. The picker shows a legacy look as what it draws, and a look the
 * person did not change is never sent again (`sameLook`).
 */

/** A stored look as the API sends it. Any field may be missing or a legacy name. */
export type NodeLook = { shape?: string; color?: string; eyes?: string };

const HEX = /^#[0-9a-f]{6}$/i;

export const PICKER_SHAPES: readonly NodeShape[] = FACE_SHAPES;
export const PICKER_EYES: readonly NodeEyes[] = FACE_EYES;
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
 * draws (`line` is sleepy, `wide` is dot, `puff` is bloom) and unknown values
 * become the fallback.
 */
export function pickerLook(look: NodeLook | null | undefined, fallback: NodeAppearance = { shape: 'orb', color: '#7FB3D5', eyes: 'dot' }): NodeAppearance {
  const rawShape = look?.shape ? (LEGACY_SHAPE[look.shape] ?? look.shape) : undefined;
  const rawEyes = look?.eyes ? (LEGACY_EYES[look.eyes] ?? look.eyes) : undefined;
  return {
    shape: PICKER_SHAPES.find((value) => value === rawShape) ?? fallback.shape,
    eyes: PICKER_EYES.find((value) => value === rawEyes) ?? fallback.eyes,
    color: look?.color && HEX.test(look.color) ? look.color.toUpperCase() : fallback.color,
  };
}

/** The `avatar` to send: the picker's names as they are, the colour as `#RRGGBB`. */
export function serverLook(look: NodeAppearance): { shape: string; color: string; eyes: string } {
  return { shape: look.shape, color: HEX.test(look.color) ? look.color.toUpperCase() : '#7FB3D5', eyes: look.eyes };
}

/**
 * What to tell the person when the server refused the look (a 400 naming
 * `avatar`), or null when the refusal was about something else. The screens
 * show it under Appearance and keep everything typed.
 */
export function lookRefusal(status: number, message: string): string | null {
  if (status !== 400 || !/(^|;\s*)avatar\b/.test(message)) return null;
  return 'Ensemble did not take this look. Pick another shape, colour or eyes.';
}

/** Two looks draw the same face. */
export function sameLook(a: NodeAppearance, b: NodeAppearance): boolean {
  return a.shape === b.shape && a.eyes === b.eyes && a.color.toUpperCase() === b.color.toUpperCase();
}

/** A look for a node made from scratch, different for each `index`. */
export function blankLook(index: number): NodeAppearance {
  const n = Math.max(0, Math.floor(index));
  return {
    shape: PICKER_SHAPES[n % PICKER_SHAPES.length]!,
    color: PICKER_COLORS[n % PICKER_COLORS.length]!,
    eyes: PICKER_EYES[Math.floor(n / PICKER_SHAPES.length) % PICKER_EYES.length]!,
  };
}
