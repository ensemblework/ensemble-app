import { colors } from '@/theme';

/**
 * Today's soft accents (docs/DESIGN_SYSTEM.md, "Today's accents"): a colour for a small icon, dot or
 * label, and its wash for the well or pill behind it. Never amber or orange.
 */
export const TONES = {
  blue: { color: colors.blue, wash: colors.blueSoft },
  purple: { color: colors.purple, wash: colors.purpleSoft },
  green: { color: colors.green, wash: colors.greenTint },
  red: { color: colors.red, wash: colors.redSoft },
  neutral: { color: colors.mu, wash: colors.s2 },
} as const;

export type Tone = keyof typeof TONES;

/** Pinned tiles take these in turn, so a row of tiles is gently varied. */
export const PIN_TONES: readonly Tone[] = ['blue', 'purple', 'green'];
