import { Platform } from 'react-native';

import { useAdaptive } from '@/components/adaptive';
import { space } from '@/theme';

/**
 * Where iPadOS puts the tab bar: from iPadOS 18 it floats at the top of the
 * window, centred, in the row the status bar leaves (the same row as a
 * navigation bar's buttons). The list column beside a detail draws its own top
 * row (`TabRootHeader`), and that row sits in the same band: on an iPad in
 * portrait the column's right edge (320 pt) is well past the bar's left edge
 * (about 210 pt on an 11 inch iPad), so buttons at the column's right end go
 * under the bar.
 *
 * The bar's width is the system's, from its five labels; about 400 pt in
 * English (measured on iPadOS 26 screenshots). `TOP_TAB_BAR_WIDTH` keeps a
 * margin over that, so a longer label or a larger text size still clears.
 */
export const TOP_TAB_BAR_WIDTH = 440;

/** Space kept between the column's buttons and the bar. */
const CLEARANCE = space.md;

/** The column's side padding (`TabRootHeader`), where its last button ends. */
const COLUMN_PADDING = space.lg;

/** True where the tab bar floats at the top of the window: iPadOS 18 and later, and the web preview standing in for it. */
export function tabBarOnTop(os: string, version: string | number | undefined): boolean {
  if (os === 'web') return true;
  if (os !== 'ios') return false;
  const major = typeof version === 'number' ? version : Number.parseInt(String(version ?? '0'), 10);
  return Number.isFinite(major) && major >= 18;
}

/**
 * True when buttons at the right end of the list column's top row would sit
 * under the floating tab bar. `window` is the window's width, `column` the
 * list column's width. Only at split width (a phone layout has no column).
 */
export function tabBarCrowdsColumn(onTop: boolean, split: boolean, window: number, column: number): boolean {
  if (!onTop || !split) return false;
  const barLeft = (window - TOP_TAB_BAR_WIDTH) / 2;
  return column - COLUMN_PADDING + CLEARANCE > barLeft;
}

const ON_TOP = tabBarOnTop(process.env.EXPO_OS ?? Platform.OS, Platform.Version);

/**
 * True when the list column's top row has room only on its left (the avatar
 * and the collapse button): its own buttons then go in the row under it, or
 * beside the large title (Agents). Always false on a phone and on Android.
 */
export function useTabBarCrowdsColumn(): boolean {
  const { split, width, sidebar } = useAdaptive();
  return tabBarCrowdsColumn(ON_TOP, split, width, sidebar);
}
