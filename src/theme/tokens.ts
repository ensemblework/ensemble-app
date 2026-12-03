/**
 * Design tokens, taken from the approved mockups in `design/source/html`
 * (the `:root` CSS variables shared by every v3 and v5 screen).
 *
 * The app is dark only: true black (#000) on every screen.
 * Change a value here, never hard-code a colour or radius in a screen.
 */

export const colors = {
  /** Screen background: true black. */
  bg: '#000000',
  /** Raised surfaces: cards, rows, sheets (s1 → s3 get lighter). */
  s1: '#141416',
  s2: '#1e1e21',
  s3: '#2a2a2e',

  /** Primary text. */
  tx: '#f4f4f5',
  /** Secondary text (body copy inside cards). */
  tx2: '#c9c9cd',
  /** Muted text: meta, timestamps, section labels. */
  mu: '#85858d',
  /** Faint text: placeholders, disabled. */
  mu2: '#5d5d64',

  /** Hairlines between rows. */
  line: 'rgba(255,255,255,0.07)',
  /** Glass fill and its edge (fallback when liquid glass is unavailable). */
  glass: 'rgba(255,255,255,0.085)',
  glassLine: 'rgba(255,255,255,0.13)',

  /** Orange: send and stop ONLY (composer send, live-thread Stop). */
  accent: '#ff7a3d',
  /** Amber: "Needs you" ONLY (badges, banners, labels). */
  amber: '#f5a524',
  /** Status colours. */
  blue: '#6aa7ff',
  green: '#4cc38a',
  red: '#f0716b',
  purple: '#a78bfa',

  /** Node chats: the user's own bubble (warm peach tint) and node bubbles. */
  bubbleOwn: 'rgba(232,163,181,0.2)',
  bubbleOwnText: '#fbe4ea',
  bubbleNode: '#1b1b1e',
  /** Agents thread: the user's own bubble (neutral grey). */
  bubbleAgentOwn: '#2a2a2e',
  /** Primary light button (Allow, Accept): near-white with black text. */
  buttonLight: '#f4f4f5',
  buttonLightText: '#000000',
} as const;

/** Corner radii used across the mockups. */
export const radius = {
  xs: 6,
  sm: 12,
  md: 16,
  lg: 18,
  xl: 22,
  /** Composer and floating capsules: half their height. */
  capsule: 999,
} as const;

/** Spacing scale (pt). Prefer `gap` over margins. */
export const space = {
  xxs: 4,
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  /** Horizontal screen padding used by every mockup. */
  screen: 20,
} as const;

/** Fixed control sizes from the design README. */
export const size = {
  /** Round glass icon buttons (back, •••, +, search). */
  iconButton: 44,
  /** Capsule composer height. */
  composer: 52,
  /** Floating tab bar height and radius (native tabs draw their own). */
  tabBar: 66,
  avatarRow: 52,
  avatarSmall: 28,
} as const;

export type ColorToken = keyof typeof colors;
