import { usePaneWidth } from '@/components/split-view';
import { size } from '@/theme';

/** The bar's side margin, and the room kept between the title and the buttons beside it. */
const EDGE = 16;
const GAP = 12;
/** Between two buttons in a row (the screens' header rows use 10). */
const BETWEEN = 10;

/**
 * The widest a custom header title (a capsule, a two-line title) may be
 * without running under the buttons beside it. iOS centres the title view and
 * never shrinks one we draw, so a fixed width (230, 260 pt) slid under a second
 * or third button at the top right on a phone. The title is centred, so it has
 * to clear the wider side: the back button (or the avatar) on the left, the
 * screen's `rightButtons` round buttons on the right.
 */
export function headerTitleWidth(paneWidth: number, rightButtons: number, cap: number): number {
  const button = size.iconButton;
  const left = EDGE + button + GAP;
  const right = rightButtons > 0 ? EDGE + rightButtons * button + (rightButtons - 1) * BETWEEN + GAP : left;
  return Math.max(120, Math.min(cap, paneWidth - 2 * Math.max(left, right)));
}

/** `headerTitleWidth` for the screen's own pane. */
export function useHeaderTitleWidth(rightButtons: number, cap: number): number {
  return headerTitleWidth(usePaneWidth(), rightButtons, cap);
}
