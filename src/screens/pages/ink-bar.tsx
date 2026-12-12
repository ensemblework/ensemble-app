import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useAdaptive } from '@/components/adaptive';
import type { InkModeName, PageInkCommand, PageInkState } from '@/dom/page-editor/commands';
import { setDeviceDrawingTools, useDeviceDrawingTools } from '@/stores/drawing-tools';
import { space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { barOrigin, defaultPlace, isVertical, MOVE_ACTIONS, placeKey, snapPlace, useInkBarPlaces, type BarArea, type BarContext, type BarPlace, type Size } from './ink-bar-place';
import { barLayout, InkPill, offersPencilTypes, PageInkPalette, PageInkRow, styledTool, type InkPaper } from './page-ink-tools';
import { showPagesSnackbar } from './pages-snackbar';

/**
 * The pen bar's place on a page, a diagram or a file (docs/SYSTEM_DESIGN.md §3, "The pen bar"): it floats over the
 * screen and takes no room, so nothing moves when it comes. It is dragged by hand (Gesture Handler and Reanimated) and
 * snaps to the nearest edge of the free area when let go, upright at the left and right; the place is remembered for
 * this kind of screen on this device. Collapse folds it to a pill (the tool in hand and its colour) that one tap
 * opens. The palette and the ink's status float beside it, on the side away from its edge. Reduced motion places it
 * without the spring. VoiceOver moves it from the bar's menu or the pill's actions.
 */

const BESIDE = space.xs;
/** Scribble (a pen's writing typed as text) is an iPad's: only there does the bar offer "Pencil types text here". */
export const IPAD = Platform.OS === 'ios' && Platform.isPad;
/** A press this soon after a drag ends belongs to the drag. */
const AFTER_DRAG_MS = 350;

/** The time, for the drag's guard (only ever read in event handlers, never while rendering). */
function clock(): number {
  return Date.now();
}
const SPRING = { damping: 24, stiffness: 280, mass: 0.8 };

/** Hides pen and drawing tools on this device at once, with Undo (the web's `useHideDrawingTools`). */
export function hideDrawingTools(): void {
  setDeviceDrawingTools(false);
  haptics.tap();
  showPagesSnackbar('Drawing tools hidden on this device. Turn them on again in Settings.', { label: 'Undo', run: () => setDeviceDrawingTools(true) });
}

/** This screen's bar place: the one chosen on this device, or where it starts. */
export function useInkBarPlace(context: BarContext): BarPlace {
  const { split } = useAdaptive();
  const stored = useInkBarPlaces((state) => state.places[placeKey(context, split)]);
  return useMemo(() => stored ?? defaultPlace(context, split), [stored, context, split]);
}

export type InkBarProps = {
  context: BarContext;
  /** The free area, as insets from this overlay's edges: under the header, over the home indicator and the keyboard. */
  area: BarArea;
  /** The bar shows (a pen touched this, or Draw is on). Without it the status alone floats where the bar would be. */
  shown: boolean;
  state: PageInkState | null;
  mode: InkModeName;
  onCommand: (command: PageInkCommand) => void;
  onDone: () => void;
  /** Lost marks, ink not saved: floats beside the bar. */
  status?: ReactNode;
  paper?: InkPaper;
  /** The page's title shares the top: the bar keeps its colours folded there. */
  compactTop?: boolean;
  onBackground?: () => void;
};

export function InkBar({ context, area: givenArea, shown, state, mode, onCommand, onDone, status, paper, compactTop = false, onBackground }: InkBarProps) {
  const { split } = useAdaptive();
  // Hosts make the area each render: the bar moves only when a side of it does.
  const area = useMemo(
    () => ({ top: givenArea.top, bottom: givenArea.bottom, left: givenArea.left, right: givenArea.right }),
    [givenArea.top, givenArea.bottom, givenArea.left, givenArea.right],
  );
  const key = placeKey(context, split);
  const place = useInkBarPlace(context);
  const setPlace = useInkBarPlaces((store) => store.setPlace);
  const folded = useInkBarPlaces((store) => store.folded[context] ?? false);
  const setFolded = useInkBarPlaces((store) => store.setFolded);
  const reduced = useReducedMotion();
  const [screen, setScreen] = useState<Size | null>(null);
  const [bar, setBar] = useState<Size | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const vertical = isVertical(place.edge);
  const barShown = shown && Boolean(state);
  if (paletteOpen && (!barShown || folded)) setPaletteOpen(false);

  // "Pencil types text here": a page's text on an iPad, once a pen was seen (the web's rule), kept on this device.
  const pencilOffered = Boolean(state && offersPencilTypes(state, IPAD));
  const pencilOn = useDeviceDrawingTools((device) => device.pencilTypes);
  const setPencilOn = useDeviceDrawingTools((device) => device.setPencilTypes);
  // The eraser's way, this device's (the web's per-device `eraseMode`), given to the ink layer by the host.
  const eraseMode = useDeviceDrawingTools((device) => device.eraseMode);
  const setEraseMode = useDeviceDrawingTools((device) => device.setEraseMode);
  const eraserModes = state?.eraserModes?.length ?? 1;
  const room = screen ? (vertical ? screen.height - area.top - area.bottom : screen.width - area.left - area.right) : 0;
  const layout = useMemo(
    () => barLayout({ room, vertical, draw: mode === 'draw', inlineAllowed: !(compactTop && place.edge === 'top'), tool: state ? styledTool(state) : 'pen', pencil: pencilOffered, eraserModes }),
    [room, vertical, mode, compactTop, place.edge, state, pencilOffered, eraserModes],
  );

  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const lifted = useSharedValue(0);
  const dragging = useSharedValue(false);
  const start = useSharedValue({ x: 0, y: 0 });
  // Hidden until it has a place (its first layout), then shown there without moving.
  const placed = useRef(false);
  const visible = useSharedValue(0);

  // To its place: at once the first time (and with reduced motion), with a spring after a drag or a new layout.
  useEffect(() => {
    if (!screen || !bar || dragging.get()) return;
    const to = barOrigin(place, screen, area, bar);
    if (!placed.current || reduced) {
      x.set(to.x);
      y.set(to.y);
      placed.current = true;
      visible.set(1);
      return;
    }
    x.set(withSpring(to.x, SPRING));
    y.set(withSpring(to.y, SPRING));
  }, [place, screen, bar, area, reduced, x, y, dragging, visible]);

  // A drag that ends over a tool is not a tap on it (where the platform still delivers the press after the pan).
  const dragEnded = useRef(0);
  const dragStarted = () => {
    dragEnded.current = Number.POSITIVE_INFINITY;
  };
  const guard =
    <A extends unknown[]>(run: (...args: A) => void) =>
    (...args: A) => {
      if (clock() - dragEnded.current < AFTER_DRAG_MS || dragEnded.current === Number.POSITIVE_INFINITY) return;
      run(...args);
    };
  const release = (at: { x: number; y: number }) => {
    dragEnded.current = clock();
    if (!screen || !bar) return;
    const next = snapPlace(at, screen, area, bar);
    haptics.select();
    setPlace(key, next);
    if (next.edge !== place.edge) AccessibilityInfo.announceForAccessibility(`Drawing tools moved to the ${next.edge === 'top' || next.edge === 'bottom' ? next.edge : `${next.edge} side`}.`);
  };
  const minX = area.left;
  const minY = area.top;
  const maxX = screen && bar ? Math.max(minX, screen.width - area.right - bar.width) : minX;
  const maxY = screen && bar ? Math.max(minY, screen.height - area.bottom - bar.height) : minY;
  const pan = usePanGesture({
    maxPointers: 1,
    minDistance: 6,
    onActivate: () => {
      'worklet';
      dragging.set(true);
      scheduleOnRN(dragStarted);
      start.set({ x: x.get(), y: y.get() });
      lifted.set(reduced ? 0 : withTiming(1, { duration: 120 }));
    },
    onUpdate: (event) => {
      'worklet';
      if (!dragging.get()) return;
      const from = start.get();
      x.set(Math.min(maxX, Math.max(minX, from.x + event.translationX)));
      y.set(Math.min(maxY, Math.max(minY, from.y + event.translationY)));
    },
    onDeactivate: () => {
      'worklet';
      if (!dragging.get()) return;
      dragging.set(false);
      lifted.set(reduced ? 0 : withTiming(0, { duration: 160 }));
      scheduleOnRN(release, { x: x.get(), y: y.get() });
    },
    onFinalize: () => {
      'worklet';
      if (!dragging.get()) return;
      dragging.set(false);
      lifted.set(0);
      scheduleOnRN(release, { x: x.get(), y: y.get() });
    },
  });
  const style = useAnimatedStyle(() => ({
    opacity: visible.get(),
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: 1 + 0.03 * lifted.get() }],
  }));

  const moveTo = (next: BarPlace) => {
    setPlace(key, next);
    AccessibilityInfo.announceForAccessibility(`Drawing tools moved to the ${next.edge === 'top' || next.edge === 'bottom' ? next.edge : `${next.edge} side`}.`);
  };
  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const move = MOVE_ACTIONS.find((action) => action.name === event.nativeEvent.actionName);
    if (move) moveTo(move.place);
  };
  const measureBar = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (!bar || bar.width !== width || bar.height !== height) setBar({ width, height });
  };

  // What floats beside the bar goes on the side away from its edge, towards the middle of the screen.
  const towardsEnd = place.along > 0.5;
  const beside =
    place.edge === 'top'
      ? { top: (bar?.height ?? 0) + BESIDE, ...(towardsEnd ? { right: 0 } : { left: 0 }), alignItems: towardsEnd ? ('flex-end' as const) : ('flex-start' as const) }
      : place.edge === 'bottom'
        ? { bottom: (bar?.height ?? 0) + BESIDE, ...(towardsEnd ? { right: 0 } : { left: 0 }), alignItems: towardsEnd ? ('flex-end' as const) : ('flex-start' as const) }
        : place.edge === 'left'
          ? { left: (bar?.width ?? 0) + BESIDE, ...(towardsEnd ? { bottom: 0 } : { top: 0 }), alignItems: 'flex-start' as const }
          : { right: (bar?.width ?? 0) + BESIDE, ...(towardsEnd ? { bottom: 0 } : { top: 0 }), alignItems: 'flex-end' as const };
  const besideWidth = screen ? Math.max(0, (vertical ? screen.width - area.left - area.right - (bar?.width ?? 0) : screen.width - area.left - area.right) - BESIDE) : 0;
  const palette = paletteOpen && barShown && !folded && state ? <PageInkPalette state={state} onCommand={onCommand} paper={paper} vertical={vertical || besideWidth < 400} /> : null;
  // A side bar's palette and status sit beside it; at the top or bottom they stack, the palette nearest the bar.
  const besideChildren =
    place.edge === 'bottom' ? (
      <>
        {status}
        {palette}
      </>
    ) : (
      <>
        {palette}
        {status}
      </>
    );

  const moveActions = MOVE_ACTIONS.filter((action) => action.place.edge !== place.edge).map(({ name, label }) => ({ name, label }));
  const primary = barShown && state ? (
    folded ? (
      <InkPill
        state={state}
        paper={paper}
        eraser={eraserModes > 1 ? eraseMode : 'stroke'}
        onExpand={guard(() => setFolded(context, false))}
        accessibilityActions={moveActions}
        onAccessibilityAction={onAccessibilityAction}
      />
    ) : (
      <PageInkRow
        state={state}
        mode={mode}
        layout={layout}
        vertical={vertical}
        paletteOpen={paletteOpen}
        onPalette={guard(setPaletteOpen)}
        onCommand={guard(onCommand)}
        onDone={guard(onDone)}
        onCollapse={() => {
          setPaletteOpen(false);
          setFolded(context, true);
          AccessibilityInfo.announceForAccessibility('Drawing tools collapsed.');
        }}
        onHide={hideDrawingTools}
        onBackground={onBackground}
        paper={paper}
        pencilTypes={pencilOffered ? { on: pencilOn, onChange: guard(setPencilOn) } : undefined}
        erase={{ mode: eraseMode, onChange: guard(setEraseMode) }}
        moves={MOVE_ACTIONS.map(({ label, place: to }) => ({ label, checked: to.edge === place.edge, onPress: () => moveTo(to) }))}
      />
    )
  ) : null;

  if (!primary && !status) return null;
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill} onLayout={(event) => setScreen({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}>
      {primary ? (
        <Animated.View pointerEvents="box-none" style={[{ position: 'absolute', left: 0, top: 0 }, style]}>
          <GestureDetector gesture={pan}>
            <View onLayout={measureBar} collapsable={false}>
              {primary}
            </View>
          </GestureDetector>
          {palette || status ? (
            <View pointerEvents="box-none" style={[{ position: 'absolute', gap: BESIDE, width: besideWidth }, beside]}>
              {besideChildren}
            </View>
          ) : null}
        </Animated.View>
      ) : (
        // No bar yet: the status floats where the bar would be.
        <StatusOnly place={place} area={area} status={status} />
      )}
    </View>
  );
}

function StatusOnly({ place, area, status }: { place: BarPlace; area: BarArea; status: ReactNode }) {
  const atBottom = place.edge === 'bottom';
  const align = place.edge === 'left' ? 'flex-start' : place.edge === 'right' ? 'flex-end' : place.along > 0.66 ? 'flex-end' : place.along < 0.33 ? 'flex-start' : 'center';
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: area.left, right: area.right, ...(atBottom ? { bottom: area.bottom } : { top: area.top }), alignItems: align }}>
      {status}
    </View>
  );
}
