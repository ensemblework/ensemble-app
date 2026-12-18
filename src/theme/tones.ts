import { colors } from './tokens';

/**
 * The app's soft accents (docs/DESIGN_SYSTEM.md, "Soft accents"): a colour for a small icon, dot or label,
 * and its wash for the well or pill behind it. Never amber or orange (amber is Needs you, orange is send and
 * stop). Colour never stands alone: every mark sits beside words that say the same thing.
 */
export const tones = {
  blue: { color: colors.blue, wash: colors.blueSoft },
  purple: { color: colors.purple, wash: colors.purpleSoft },
  green: { color: colors.green, wash: colors.greenTint },
  red: { color: colors.red, wash: colors.redSoft },
  neutral: { color: colors.tx2, wash: colors.s2 },
} as const;

export type Tone = keyof typeof tones;
