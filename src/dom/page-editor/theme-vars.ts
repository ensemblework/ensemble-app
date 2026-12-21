import type { CSSProperties } from 'react';

import { colors, radius } from '@/theme/tokens';

/** The app's tokens as the variables editor.css reads, set on the editor's root (`.ens-page-editor`). */
export const themeVars = {
  '--pe-bg': colors.bg,
  '--pe-s1': colors.s1,
  '--pe-s2': colors.s2,
  '--pe-s3': colors.s3,
  '--pe-tx': colors.tx,
  '--pe-tx2': colors.tx2,
  '--pe-mu': colors.mu,
  '--pe-mu2': colors.mu2,
  '--pe-line': colors.line,
  '--pe-blue': colors.blue,
  '--pe-green': colors.green,
  '--pe-red': colors.red,
  '--pe-purple': colors.purple,
  '--pe-amber': colors.amber,
  '--pe-ink-brown': colors.inkBrown,
  '--pe-ink-orange': colors.inkOrange,
  '--pe-ink-yellow': colors.inkYellow,
  '--pe-ink-pink': colors.inkPink,
  '--pe-highlight-yellow': colors.highlightYellow,
  '--pe-highlight-green': colors.highlightGreen,
  '--pe-highlight-blue': colors.highlightBlue,
  '--pe-highlight-pink': colors.highlightPink,
  '--pe-radius-xs': `${radius.xs}px`,
  '--pe-radius-sm': `${radius.sm}px`,
} as CSSProperties;

function rgb(hex: string): string {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? [...value].map((digit) => digit + digit).join('') : value.slice(0, 6);
  return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)).join(' ');
}

/**
 * The Hub's variables the ink layer's stylesheet reads (src/vendor/ink/ink.css: the selection bar, lasso and
 * eraser guides), from the app's tokens. Its accent is the app's blue: orange is only send and stop.
 */
export const inkVars: Record<string, string> = {
  '--accent-rgb': rgb(colors.blue),
  '--accent-hover': colors.blue,
  '--accent-fg': '#ffffff',
  '--panel': colors.s1,
  '--bg': colors.bg,
  '--hover': colors.s2,
  '--line-strong': colors.line,
  '--muted': colors.mu,
  // The ink layer's own text and guides (the eraser's circle among them): the app's light text on its dark paper.
  '--ink': colors.tx,
  '--danger': colors.red,
  '--ease': 'cubic-bezier(0.2, 0.8, 0.2, 1)',
};
