import { useMemo } from 'react';
import type { GestureResponderEvent, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAdaptive } from '@/components/adaptive';
import { colors, size } from '@/theme';

/**
 * iPad popovers. On an iPad a menu or a choice opens next to the control that
 * asked for it (Apple HIG), not at the bottom of a 13 inch screen. The app's
 * root notes every touch (`noteTouch`), and `GlassButton` notes its own frame
 * (`noteAnchor`), so a sheet opened right after a tap knows where it came
 * from without each caller passing it in. On a phone nothing changes.
 */
export type Anchor = { x: number; y: number; width: number; height: number; at: number };

let last: Anchor | null = null;
/** A sheet that opens this long after the tap still counts as opened by it (a sheet may wait for another to close). */
const FRESH_MS = 1500;
/** A touch point stands for a control about this size around it. */
const TOUCH_BOX = 44;
/** A popover's width, as Apple's menus and short lists on iPad. */
export const POPOVER_WIDTH = 340;
const EDGE = 12;
const GAP = 8;

/**
 * The root's `onTouchStart`: where the finger went down. (Not the view it went down on: an iOS
 * action sheet anchored to a view React Native drew without a native view would crash on iPad.)
 */
export function noteTouch(event: GestureResponderEvent) {
  const { pageX, pageY } = event.nativeEvent;
  last = { x: pageX - TOUCH_BOX / 2, y: pageY - TOUCH_BOX / 2, width: TOUCH_BOX, height: TOUCH_BOX, at: Date.now() };
}

/**
 * A control's own frame in the window, when it can measure itself (a glass button as it is
 * pressed). Kept only when it holds the point just touched: a frame measured somewhere else than
 * where the control is drawn (a native header item) never moves a popover away from the finger.
 */
export function noteAnchor(frame: { x: number; y: number; width: number; height: number }) {
  const touched = last ? { x: last.x + last.width / 2, y: last.y + last.height / 2 } : null;
  if (touched && !contains(frame, touched, 8)) return;
  last = { ...frame, at: Date.now() };
}

function contains(frame: { x: number; y: number; width: number; height: number }, point: { x: number; y: number }, slop: number): boolean {
  return point.x >= frame.x - slop && point.x <= frame.x + frame.width + slop && point.y >= frame.y - slop && point.y <= frame.y + frame.height + slop;
}

/** The control a sheet opening now came from, if it was tapped just before. */
export function freshAnchor(now: number = Date.now()): Anchor | null {
  return last && now - last.at <= FRESH_MS ? last : null;
}

/**
 * Where a popover goes for a control at `anchor`: under it, centred on it and
 * kept inside the window; above it when there is more room there. `maxHeight`
 * is the room it has.
 */
export function popoverFrame(
  anchor: Pick<Anchor, 'x' | 'y' | 'width' | 'height'>,
  window: { width: number; height: number },
  insets: { top: number; bottom: number },
  width: number = POPOVER_WIDTH,
): { left: number; width: number; top?: number; bottom?: number; maxHeight: number } {
  const left = Math.round(Math.min(Math.max(anchor.x + anchor.width / 2 - width / 2, EDGE), window.width - width - EDGE));
  const below = window.height - insets.bottom - EDGE - (anchor.y + anchor.height + GAP);
  const above = anchor.y - GAP - insets.top - EDGE;
  if (below >= 280 || below >= above) return { left, width, top: Math.round(anchor.y + anchor.height + GAP), maxHeight: Math.max(120, Math.floor(below)) };
  return { left, width, bottom: Math.round(window.height - anchor.y + GAP), maxHeight: Math.max(120, Math.floor(above)) };
}

export type SheetPlacement = {
  /** Anchored to its control (iPad, just tapped): absolute frame for the card. Clear backdrop. */
  popover: ViewStyle | null;
  /** Not anchored, on an iPad: a form sheet's width, centred. */
  card: ViewStyle | null;
};

/**
 * How a sheet the app draws itself sits: as a popover by the control that
 * opened it on an iPad, else a form sheet's width there, else as it is on a
 * phone (both null). The control is read once, when the sheet opens
 * (`visible`): a turn or a Stage Manager resize while it is open only keeps
 * the popover inside the window. A sheet with a text field passes
 * `popover: false` and stays the centred card, which keeps above the
 * keyboard (a popover is placed by its control and would not move).
 */
export function useSheetPlacement(visible: boolean, { popover: allowed = true }: { popover?: boolean } = {}): SheetPlacement {
  const { split, width, height } = useAdaptive();
  const insets = useSafeAreaInsets();
  const anchor = useMemo(() => (visible && allowed ? freshAnchor() : null), [visible, allowed]);
  return useMemo(() => {
    if (!split) return { popover: null, card: null };
    if (!anchor) return { popover: null, card: { width: Math.min(size.form, width - 48), alignSelf: 'center' } };
    const frame = popoverFrame(anchor, { width, height }, insets);
    return { popover: { position: 'absolute', margin: 0, boxShadow: `0 12px 40px ${colors.shadow}`, ...frame }, card: null };
  }, [split, anchor, width, height, insets]);
}
