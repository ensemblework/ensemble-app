import { useWindowDimensions } from 'react-native';

import { size } from '@/theme';

/**
 * One code path for iPhone, iPad and Android tablets: the layout changes only
 * at these window widths (pt), never by device. A window is what the app gets,
 * so an iPad in Split View, Slide Over or a small Stage Manager window gets the
 * phone layout, exactly like an iPhone (docs/SYSTEM_DESIGN.md §3, "iPad and
 * tablets").
 */
export const breakpoints = {
  /**
   * iPad regular width and up: iPad mini in portrait (744), every iPad in
   * portrait or landscape, two thirds of a Split View, a wide Stage Manager
   * window. Lists sit beside their detail; screens keep a readable width.
   */
  split: 700,
  /** An iPad in landscape, or a 13 inch iPad in portrait: Today goes to two columns and the list grows. */
  wide: 1000,
} as const;

export type Adaptive = {
  width: number;
  height: number;
  /** The list sits beside its detail (Agents, Node, Pages, More). */
  split: boolean;
  /** Room for two columns of cards (Today). */
  wide: boolean;
  /** The list's width when it sits beside a detail. */
  sidebar: number;
};

export function adaptiveFor(width: number, height: number): Adaptive {
  const split = width >= breakpoints.split;
  const wide = width >= breakpoints.wide;
  return { width, height, split, wide, sidebar: wide ? size.sidebarWide : size.sidebar };
}

/** The window's layout class. Re-renders on rotation, Split View and Stage Manager resizes. */
export function useAdaptive(): Adaptive {
  const { width, height } = useWindowDimensions();
  return adaptiveFor(width, height);
}

/**
 * Side padding that centres a column of at most `max` pt in a pane `width`
 * wide, never less than `min` (the phone's own padding). Use it as
 * `paddingHorizontal` on a list's content so the scroll indicator stays at the
 * window's edge, as in Apple's readable content guide.
 */
export function readableInset(width: number, min: number, max: number = size.readable): number {
  return Math.max(min, Math.floor((width - max) / 2));
}

/**
 * The card of a sheet drawn in the app (a picker, a menu, a short form): on a
 * phone it keeps its own width; on an iPad it is a form sheet's width,
 * centred, instead of stretching across the screen. Add it last to the card's
 * style. `within`: the width it sits in, when that is a pane beside the list
 * rather than the window. `null` on a phone, so nothing changes there.
 */
export function useSheetCard(within?: number): { width: number; alignSelf: 'center' } | null {
  const { split, width } = useAdaptive();
  return split ? { width: Math.min(size.form, (within ?? width) - 48), alignSelf: 'center' } : null;
}
