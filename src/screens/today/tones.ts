import { colors, tones } from '@/theme';

/**
 * Today's soft accents (docs/DESIGN_SYSTEM.md, "Soft accents"): the app's `tones`, with a quieter grey for
 * marks that carry no colour (a tag that is neither due nor high). Never amber or orange.
 */
export const TONES = {
  ...tones,
  neutral: { color: colors.mu, wash: colors.s2 },
} as const;

export type Tone = keyof typeof TONES;

/** Pinned tiles take these in turn, so a row of tiles is gently varied. */
export const PIN_TONES: readonly Tone[] = ['blue', 'purple', 'green'];
