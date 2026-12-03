import type { TextStyle } from 'react-native';

import { colors } from './tokens';

/**
 * Type scale from the mockups: heavy titles (~31 pt), body 15–16 pt,
 * meta and timestamps 12–13 pt in muted grey. System font (SF Pro on iOS,
 * Roboto on Android); monospace for commands, paths and code.
 */
export const fonts = {
  mono: process.env.EXPO_OS === 'ios' ? 'Menlo' : 'monospace',
} as const;

export const type = {
  /** Screen titles: "Good evening", "Agents", "Chats". */
  largeTitle: { fontSize: 31, fontWeight: '700', letterSpacing: -0.9, color: colors.tx },
  /** Page titles inside Pages, profile names. */
  title: { fontSize: 25, fontWeight: '700', letterSpacing: -0.7, color: colors.tx },
  /** Row titles, card headings. */
  headline: { fontSize: 17, fontWeight: '600', color: colors.tx },
  /** Default body copy and chat bubbles. */
  body: { fontSize: 16, lineHeight: 22, color: colors.tx },
  /** Secondary body copy (row subtitles, card text). */
  callout: { fontSize: 15, lineHeight: 20, color: colors.tx2 },
  /** Meta: timestamps, counts, captions. */
  meta: { fontSize: 13, color: colors.mu },
  /** Uppercase section labels: PINNED, MORNING BRIEF, NEEDS YOU. */
  section: { fontSize: 12.5, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase', color: colors.mu },
  /** Commands, file paths, diffs, code. */
  mono: { fontSize: 13.5, fontFamily: fonts.mono, color: colors.tx },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;
