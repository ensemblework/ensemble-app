import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useAdaptive } from '@/components/adaptive';
import type { InkModeName, PageInkCommand, PageInkState } from '@/dom/page-editor/commands';
import { setDeviceDrawingTools, useDeviceDrawingTools } from '@/stores/drawing-tools';
import { space } from '@/theme';
import { haptics } from '@/utils/haptics';

import type { IconName } from '@/components/icon';

import { barOrigin, defaultPlace, dockedPlace, isVertical, MOVE_ACTIONS, placeAt, placeKey, snapPlace, useInkBarPlaces, type BarArea, type BarContext, type BarEdge, type BarPlace, type Size } from './ink-bar-place';
import { expected, shownState, stillPending, type PendingCommand } from './ink-optimistic';
import { barLayout, InkGrip, InkPill, offersPencilTypes, PageInkRow, styledTool, toolAfterTap, ToolOptions, type InkPaper } from './page-ink-tools';
import { showPagesSnackbar } from './pages-snackbar';

/**
 * The pen bar's place on a page, a diagram or a file (docs/SYSTEM_DESIGN.md §3, "The pen bar"), as the web docks its
 * row: it floats over the screen and takes no room, so nothing moves when it comes. It is dragged by its grip (a
 * phone's row has none, so there by the whole bar; Gesture Handler and Reanimated) and snaps to the nearest edge of
 * the free area when let go: its home place (the host's own) at its home edge, else centred along the edge, in a
 * column at a side when the area is at least 560 pt tall (else at the bottom). The place is remembered for this kind
 * of screen on this device. Minimise folds it to a pill (the tool in hand and its colour) that one tap opens and that
 * drags too. The palette and the ink's status float beside it, on the side away from its edge. Reduced motion places
 * it without the spring. More drawing options › Move to, and the pill's VoiceOver actions, move it without a drag.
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
  const stored = useInkBarPlaces((state) => state.places[placeKey(context)]);
  return useMemo(() => stored ?? defaultPlace(context, split), [stored, context, split]);
}

const DOCK_ICONS: Record<BarEdge, IconName> = { top: 'dockTop', bottom: 'dockBottom', left: 'dockLeft', right: 'dockRight' };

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
  onBackground?: () => void;
};

export function InkBar({ context, area: givenArea, shown, state: layerState, mode, onCommand: sendToLayer, onDone, status, paper, onBackground }: InkBarProps) {
  // What the bar draws: the layer's state with the picks it sent and the layer has not shown yet (ink-optimistic.ts).
  const [pending, setPending] = useState<PendingCommand[]>([]);
  const [now, setNow] = useState(0);
  const waiting = layerState ? stillPending(layerState, pending, now) : [];
  const state = layerState && waiting.length ? shownState(layerState, waiting) : layerState;
  // A command that never shows is let go after a while: look again then.
  useEffect(() => {
    if (!waiting.length) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [waiting.length, pending]);
  const onCommand = useCallback(
    (command: PageInkCommand) => {
      const base = layerState ? shownState(layerState, pending) : null;
      const ahead = base ? expected(base, command, command.type === 'toggleTool' ? toolAfterTap(base, base.tool) : undefined) : null;
      if (ahead) {
        const at = Date.now();
        setNow(at);
        setPending((list) => [...list.filter((entry) => at - entry.at < 1000), { at, command: ahead }]);
      }
      sendToLayer(command);
    },
    [layerState, pending, sendToLayer],
  );
  const { split } = useAdaptive();
  // Hosts make the area each render: the bar moves only when a side of it does.
  const area = useMemo(
    () => ({ top: givenArea.top, bottom: givenArea.bottom, left: givenArea.left, right: givenArea.right }),
    [givenArea.top, givenArea.bottom, givenArea.left, givenArea.right],
  );
  const key = placeKey(context);
  const home = useMemo(() => defaultPlace(context, split), [context, split]);
  const chosen = useInkBarPlace(context);
  const setPlace = useInkBarPlaces((store) => store.setPlace);
  const clearPlace = useInkBarPlaces((store) => store.clearPlace);
  const folded = useInkBarPlaces((store) => store.folded[context] ?? false);
  const setFolded = useInkBarPlaces((store) => store.setFolded);
  const reduced = useReducedMotion();
  const [screen, setScreen] = useState<Size | null>(null);
  const [bar, setBar] = useState<Size | null>(null);
  // The tool's options (the bar's second row) show unless folded away, remembered on this device.
  const paletteOpen = useDeviceDrawingTools((device) => device.toolOptions);
  const setToolOptions = useDeviceDrawingTools((device) => device.setToolOptions);
  const setPaletteOpen = setToolOptions;
  // At a side the tools stand in a column only with room for one; else they sit at the bottom.
  const areaHeight = screen ? screen.height - area.top - area.bottom : 0;
  const place = useMemo(() => (screen ? dockedPlace(chosen, areaHeight) : chosen), [screen, chosen, areaHeight]);
  const vertical = isVertical(place.edge);
  const barShown = shown && Boolean(state);

  // "Pencil types text here": a page's text on an iPad, once a pen was seen (the web's rule), kept on this device.
  const pencilOffered = Boolean(state && offersPencilTypes(state, IPAD));
  const pencilOn = useDeviceDrawingTools((device) => device.pencilTypes);
  const setPencilOn = useDeviceDrawingTools((device) => device.setPencilTypes);
  // The eraser's way, this device's (the web's per-device `eraseMode`), given to the ink layer by the host.
  const eraseMode = useDeviceDrawingTools((device) => device.eraseMode);
  const setEraseMode = useDeviceDrawingTools((device) => device.setEraseMode);
  const eraserSize = useDeviceDrawingTools((device) => device.eraserSize);
  const setEraserSize = useDeviceDrawingTools((device) => device.setEraserSize);
  const eraserModes = state?.eraserModes?.length ?? 1;
  // Pencil only, this device's (on by default): once a pen was seen, a finger scrolls and only the pen draws.
  const pencilOnly = useDeviceDrawingTools((device) => device.pencilOnly);
  const setPencilOnly = useDeviceDrawingTools((device) => device.setPencilOnly);
  const pencilSwitch = Boolean(state?.penSeen);
  const room = screen ? (vertical ? screen.height - area.top - area.bottom : screen.width - area.left - area.right) : 0;
  // Colours and widths live in the tool's options row (GoodNotes' second row), never inline in the bar.
  const layout = useMemo(
    () => barLayout({ room, vertical, draw: mode === 'draw', inlineAllowed: false, tool: state ? styledTool(state) : 'pen', eraserModes, pencilSwitch }),
    [room, vertical, mode, state, eraserModes, pencilSwitch],
  );

  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const lifted = useSharedValue(0);
  const dragging = useSharedValue(false);
  const start = useSharedValue({ x: 0, y: 0 });
  const pointer = useSharedValue({ x: 0, y: 0 });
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
  /** Chooses a place: kept on this device, or forgotten at the home place (the web removes its key there). */
  const choose = (next: BarPlace) => {
    if (next.edge === home.edge && next.along === home.along) clearPlace(key);
    else setPlace(key, next);
  };
  // The overlay's place in the window: the pointer's release point is read in window points.
  const overlay = useRef<ComponentRef<typeof View>>(null);
  const overlayAt = useRef({ x: 0, y: 0 });
  const release = (at: { x: number; y: number }) => {
    dragEnded.current = clock();
    if (!screen || !bar) return;
    const next = snapPlace({ x: at.x - overlayAt.current.x, y: at.y - overlayAt.current.y }, screen, area, home);
    haptics.select();
    choose(next);
    const shown = dockedPlace(next, areaHeight);
    if (shown.edge !== place.edge) AccessibilityInfo.announceForAccessibility(`Drawing tools moved to the ${shown.edge}.`);
  };
  const minX = area.left;
  const minY = area.top;
  const maxX = screen && bar ? Math.max(minX, screen.width - area.right - bar.width) : minX;
  const maxY = screen && bar ? Math.max(minY, screen.height - area.bottom - bar.height) : minY;
  const pan = usePanGesture({
    maxPointers: 1,
    minDistance: 6,
    onActivate: (event) => {
      'worklet';
      dragging.set(true);
      pointer.set({ x: event.absoluteX, y: event.absoluteY });
      scheduleOnRN(dragStarted);
      start.set({ x: x.get(), y: y.get() });
      lifted.set(reduced ? 0 : withTiming(1, { duration: 120 }));
    },
    onUpdate: (event) => {
      'worklet';
      if (!dragging.get()) return;
      const from = start.get();
      pointer.set({ x: event.absoluteX, y: event.absoluteY });
      x.set(Math.min(maxX, Math.max(minX, from.x + event.translationX)));
      y.set(Math.min(maxY, Math.max(minY, from.y + event.translationY)));
    },
    onDeactivate: () => {
      'worklet';
      if (!dragging.get()) return;
      dragging.set(false);
      lifted.set(reduced ? 0 : withTiming(0, { duration: 160 }));
      scheduleOnRN(release, pointer.get());
    },
    onFinalize: () => {
      'worklet';
      if (!dragging.get()) return;
      dragging.set(false);
      lifted.set(0);
      scheduleOnRN(release, pointer.get());
    },
  });
  const style = useAnimatedStyle(() => ({
    opacity: visible.get(),
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: 1 + 0.03 * lifted.get() }],
  }));

  const moveTo = (edge: BarEdge) => {
    const next = placeAt(edge, home);
    choose(next);
    AccessibilityInfo.announceForAccessibility(`Drawing tools moved to the ${dockedPlace(next, areaHeight).edge}.`);
  };
  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const move = MOVE_ACTIONS.find((action) => action.name === event.nativeEvent.actionName);
    if (move) moveTo(move.edge);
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
  // Choosing the eraser's size or way takes up the eraser (the web's rule for its way).
  const takeEraser = () => {
    if (state && state.tool !== 'eraser') onCommand({ type: 'tool', tool: 'eraser' });
  };
  const palette =
    paletteOpen && barShown && !folded && state ? (
      <ToolOptions
        state={state}
        onCommand={guard(onCommand)}
        paper={paper}
        vertical={vertical && besideWidth < 2 * 44 * 3}
        maxWidth={besideWidth}
        erase={{
          mode: eraserModes > 1 ? eraseMode : 'stroke',
          size: eraserSize,
          onMode: guard((way) => {
            setEraseMode(way);
            takeEraser();
          }),
          onSize: guard((size) => {
            setEraserSize(size);
            takeEraser();
          }),
        }}
      />
    ) : null;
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

  const moveActions = MOVE_ACTIONS.filter((action) => action.edge !== place.edge).map(({ name, label }) => ({ name, label }));
  // The grip holds the drag where the row has one; a phone's row and the pill are dragged whole.
  const gripDrags = barShown && !folded && layout.grip;
  const grip = gripDrags ? (
    <GestureDetector gesture={pan}>
      {/* The detector attaches to a host view (the grip is a component of its own). */}
      <View collapsable={false}>
        <InkGrip vertical={vertical} />
      </View>
    </GestureDetector>
  ) : null;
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
        onMinimise={() => {
          setFolded(context, true);
          AccessibilityInfo.announceForAccessibility('Drawing tools minimised.');
        }}
        onHide={hideDrawingTools}
        onBackground={onBackground}
        paper={paper}
        grip={grip}
        pencilTypes={pencilOffered ? { on: pencilOn, onChange: guard(setPencilOn) } : undefined}
        pencilOnly={{ on: pencilOnly, onChange: guard(setPencilOnly) }}
        erase={{ mode: eraseMode, onChange: guard(setEraseMode) }}
        eraserSize={eraserSize}
        moves={MOVE_ACTIONS.map(({ edge, title, label }) => ({ title, label, icon: DOCK_ICONS[edge], checked: edge === place.edge, onPress: () => moveTo(edge) }))}
      />
    )
  ) : null;

  if (!primary && !status) return null;
  return (
    <View
      ref={overlay}
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
      onLayout={(event) => {
        setScreen({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height });
        overlay.current?.measureInWindow((left, top) => {
          overlayAt.current = { x: left, y: top };
        });
      }}>
      {primary ? (
        <Animated.View pointerEvents="box-none" style={[{ position: 'absolute', left: 0, top: 0 }, style]}>
          {gripDrags ? (
            <View onLayout={measureBar} collapsable={false}>
              {primary}
            </View>
          ) : (
            <GestureDetector gesture={pan}>
              <View onLayout={measureBar} collapsable={false}>
                {primary}
              </View>
            </GestureDetector>
          )}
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
