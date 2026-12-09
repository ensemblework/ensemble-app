import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { RefreshControl, View, type LayoutRectangle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  interpolate,
  LinearTransition,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import type { BoardCard, BoardColumnView } from '@/api/hub/boards';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import {
  ARM_DISTANCE,
  AUTOSCROLL_EDGE,
  AUTOSCROLL_SPEED,
  BIN_GAP,
  BIN_HEIGHT,
  binTop,
  columnAt,
  DROP_SPRING,
  dropIndex,
  edgeSpeed,
  hitCard,
  LIFT_DELAY,
  LIFT_SCALE,
  LIFT_SPRING,
  columnItems,
  columnsInView,
  heldColumn,
  overBin,
  placeOf,
  SIDE_DWELL,
  SIDE_EDGE,
  SIDE_REPEAT,
  sideOf,
  springStep,
  stackColumn,
  TILT_REST,
  TILT_SPRING,
  tiltFor,
} from './board-drag';

const PAD = space.screen;
/** Space between cards, as in the mockup, and above the first. */
const CARD_GAP = 10;
const LIST_TOP = 2;
/** A column's own header (its name and count) when several columns are in view. */
const COLUMN_HEADER = 34;
/** Cards make room for a held card, and close up behind it, with the web board's reorder spring. */
const MAKE_ROOM = LinearTransition.springify().stiffness(300).damping(26);

export type BoardPagerHandle = {
  /** Turns the board to a column (a tab was tapped). */
  show: (index: number) => void;
};

type Held = { card: BoardCard; from: { column: number; index: number }; height: number };
type Drag = { id: string; height: number; grabX: number; grabY: number; from: { column: number; index: number } };

type Props = {
  ref?: Ref<BoardPagerHandle>;
  columns: BoardColumnView[];
  columnWidth: number;
  gap: number;
  /** The column the board opens on. */
  initial: number;
  onCurrent: (index: number) => void;
  /** Points at the bottom that the tab bar covers. */
  bottomInset: number;
  refreshing: boolean;
  onRefresh: () => void;
  renderCard: (card: BoardCard, column: BoardColumnView) => ReactNode;
  /** The copy of a card that follows the finger. */
  renderLifted: (card: BoardCard, column: BoardColumnView) => ReactNode;
  emptyText: (column: BoardColumnView) => string;
  /** A card was dropped in a new place: `index` counts the other cards in `to`. */
  onMove: (card: BoardCard, to: BoardColumnView, index: number) => void;
  /** A card was dropped on the bin (shown at the bottom while a card is held): delete it. */
  onDelete?: (card: BoardCard, column: BoardColumnView) => void;
  /** How many columns the screen expects in view, until the board has measured itself (`columnsInView`). */
  inViewHint?: number;
};

/**
 * The board's columns, one per swipe, each its own list (design/05-pages-and-boards/03-board.png),
 * and dragging cards between them as on the web board: hold a card and it lifts (a little larger,
 * tilted, with a shadow and a haptic); move it up or down to reorder, the other cards making room;
 * rest it at a side of the screen to turn to the next column; let go and it lands where its gap
 * is. While a card is held a bin shows at the bottom: let go over it and the card goes to
 * `onDelete` (which asks first). A plain tap still opens the card, and a swipe still scrolls.
 */
export function BoardPager({ ref, columns, columnWidth, gap, initial, onCurrent, bottomInset, refreshing, onRefresh, renderCard, renderLifted, emptyText, onMove, onDelete, inViewHint = 1 }: Props) {
  const reduced = useReducedMotion();
  const pager = useAnimatedRef<Animated.ScrollView>();
  const step = columnWidth + gap;
  const [size, setSize] = useState({ width: 0, height: 0 });
  // An iPad shows several whole columns at once (`boardColumnWidth`): each gets a header, any of
  // them takes a held card, and the board turns until its last column is in view.
  const inView = size.width ? columnsInView(size.width, columnWidth, gap, PAD) : inViewHint;
  const listTop = LIST_TOP + (inView > 1 ? COLUMN_HEADER : 0);
  const [held, setHeld] = useState<Held | null>(null);
  const [slot, setSlot] = useState<{ column: number; index: number } | null>(null);
  // A dropped card waits, still held, until the board shows it in its new place (the query cache
  // tells React a tick after the move): it never flashes back to where it was.
  const [arriving, setArriving] = useState<{ id: string; column: number; index: number } | null>(null);
  // The card just dropped: it takes its new place without sliding there from its old one.
  const [landed, setLanded] = useState<string | null>(null);

  // Shared with the UI thread: where every card is, how far each list is scrolled, the finger.
  const pagerX = useSharedValue(initial * step);
  const page = useSharedValue(initial);
  // A turn the app makes (a tab tapped, a held card resting at a side): the column is already
  // the new one, so the scroll on its way there must not flick it back through the ones between.
  const turningTo = useSharedValue(-1);
  const area = useSharedValue({ width: 0, height: 0 });
  const order = useSharedValue<string[][]>([]);
  const heights = useSharedValue<Record<string, number>>({});
  const scrolls = useSharedValue<number[]>([]);
  const maxScrolls = useSharedValue<number[]>([]);
  const scrollRequest = useSharedValue<{ column: number; y: number } | null>(null);
  const drag = useSharedValue<Drag | null>(null);
  const dropping = useSharedValue(false);
  const finger = useSharedValue({ x: 0, y: 0 });
  // Where the card lifted, and whether the finger has moved off since: only then do the sides
  // and ends of the board start turning or scrolling it (a card held still never runs off).
  const liftedAt = useSharedValue({ x: 0, y: 0 });
  const armed = useSharedValue(false);
  const target = useSharedValue({ column: -1, index: -1 });
  const floatX = useSharedValue(0);
  const floatY = useSharedValue(0);
  const lift = useSharedValue(0);
  const tilt = useSharedValue({ x: 0, v: 0 });
  const speed = useSharedValue(0);
  const speedAge = useSharedValue(0);
  const dwell = useSharedValue(0);
  // The bin: whether the held card is over it, and how far it has gone into it (0 to 1).
  const canBin = useSharedValue(Boolean(onDelete));
  const inBin = useSharedValue(false);
  // 0 to 1 as the card goes over the bin (it shrinks and fades under it), and back.
  const hover = useSharedValue(0);
  const binned = useSharedValue(0);
  useEffect(() => {
    canBin.set(Boolean(onDelete));
  }, [onDelete, canBin]);

  useEffect(() => {
    order.set(columns.map((column) => column.cards.map((card) => card.id)));
  }, [columns, order]);
  useEffect(() => {
    if (!landed) return;
    const frame = requestAnimationFrame(() => setLanded(null));
    return () => cancelAnimationFrame(frame);
  }, [landed]);

  useImperativeHandle(
    ref,
    () => ({
      show: (index: number) => {
        scheduleOnUI(() => {
          'worklet';
          // Already there (the tab in view was tapped): nothing to wait for.
          if (Math.abs(pagerX.get() - index * step) < 1) return;
          turningTo.set(index);
          page.set(index);
          scrollTo(pager, index * step, 0, true);
        });
      },
    }),
    [pager, step, turningTo, page, pagerX],
  );

  const onPagerScroll = useAnimatedScrollHandler(
    {
      onScroll: (event) => {
        pagerX.set(event.contentOffset.x);
        const turning = turningTo.get();
        if (turning >= 0) {
          if (Math.abs(event.contentOffset.x - turning * step) < 1) turningTo.set(-1);
          return;
        }
        const count = order.get().length;
        const next = Math.max(0, Math.min(count - 1, Math.round(event.contentOffset.x / step)));
        if (count && next !== page.get()) page.set(next);
      },
      // A finger on the board takes over from a turn still on its way.
      onBeginDrag: () => {
        turningTo.set(-1);
      },
    },
    [step],
  );
  // A column change ticks: a JS-side callback, as worklets cannot call expo-haptics.
  const columnTick = useCallback(() => haptics.select(), []);
  useAnimatedReaction(
    () => page.get(),
    (next, previous) => {
      if (previous === null || next === previous) return;
      scheduleOnRN(onCurrent, next);
      // A held card turning the board has its own tick (`turnTick`).
      if (!drag.get()) scheduleOnRN(columnTick);
    },
    [onCurrent, columnTick],
  );

  // React side of a drag: lift, move the gap, land. The latest board and callbacks are read
  // through a ref, so a callback the UI thread kept from an earlier render is never stale.
  const latest = useRef({ columns, held, onMove, onDelete });
  useLayoutEffect(() => {
    latest.current = { columns, held, onMove, onDelete };
  }, [columns, held, onMove, onDelete]);
  const liftCard = useCallback(
    (id: string, height: number) => {
      const { columns: now } = latest.current;
      const from = placeOf(now, id);
      const card = from ? now[from.column]!.cards[from.index] : undefined;
      if (!from || !card) {
        drag.set(null);
        return;
      }
      setHeld({ card, from, height });
      setSlot(from);
    },
    [drag],
  );
  const moveSlot = useCallback((column: number, index: number) => setSlot({ column, index }), []);
  const turnTick = useCallback(() => haptics.select(), []);
  const dropTick = useCallback(() => haptics.drop(), []);
  const binTick = useCallback(() => haptics.select(), []);
  const finish = useCallback(
    (id: string | null) => {
      setHeld(null);
      setSlot(null);
      setArriving(null);
      if (id) setLanded(id);
      drag.set(null);
      dropping.set(false);
    },
    [drag, dropping],
  );
  // Let go over the bin: the card goes back to its place while `onDelete` asks to delete it.
  const binDrop = useCallback(() => {
    const { columns: now, held: lifted, onDelete: remove } = latest.current;
    finish(lifted?.card.id ?? null);
    const column = lifted ? now[lifted.from.column] : undefined;
    if (lifted && column && remove) remove(lifted.card, column);
  }, [finish]);
  const land = useCallback(
    (column: number, index: number) => {
      const { columns: now, held: lifted, onMove: move } = latest.current;
      if (lifted && (column !== lifted.from.column || index !== lifted.from.index) && now[column]) {
        move(lifted.card, now[column]!, index);
        setArriving({ id: lifted.card.id, column, index });
        return;
      }
      finish(lifted?.card.id ?? null);
    },
    [finish],
  );
  // The board shows the card in its new place: let go of it in this same render.
  const arrived = arriving ? placeOf(columns, arriving.id) : null;
  if (arriving && arrived && arrived.column === arriving.column && arrived.index === arriving.index) {
    setArriving(null);
    setHeld(null);
    setSlot(null);
    setLanded(arriving.id);
  }
  // The move never showed (the server said no, or another change came first): let go anyway.
  useEffect(() => {
    if (!arriving) return;
    const wait = setTimeout(() => finish(arriving.id), 800);
    return () => clearTimeout(wait);
  }, [arriving, finish]);

  const frame = useFrameCallback((info) => {
    'worklet';
    const active = drag.get();
    if (!active) return;
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);

    // The tilt follows the finger's sideways speed and settles when it stops.
    speedAge.set(speedAge.get() + dt);
    if (speedAge.get() > 0.048) speed.set(speed.get() * Math.exp(-dt * 14));
    const lean = reduced || dropping.get() ? 0 : tiltFor(speed.get()) + TILT_REST;
    const was = tilt.get();
    tilt.set(springStep(was.x, was.v, lean, TILT_SPRING.stiffness, TILT_SPRING.damping, dt));
    if (dropping.get()) return;

    const { width, height } = area.get();
    const at = finger.get();
    const count = order.get().length;

    // Over the bin: the board holds still (no turning, scrolling or gap moves) until it leaves.
    const binning = canBin.get() && armed.get() && overBin(at.y, height, bottomInset);
    if (binning !== inBin.get()) {
      inBin.set(binning);
      hover.set(withTiming(binning ? 1 : 0, { duration: 140 }));
      scheduleOnRN(binTick);
    }
    if (binning) {
      dwell.set(0);
      return;
    }

    // Resting at a side turns the board to the next column, then again after a longer wait.
    const side = armed.get() ? sideOf(at.x, width, SIDE_EDGE) : 0;
    const next = page.get() + side;
    if (side !== 0 && next >= 0 && next <= count - inView) {
      dwell.set(dwell.get() + dt * 1000);
      if (dwell.get() >= SIDE_DWELL) {
        dwell.set(SIDE_DWELL - SIDE_REPEAT);
        turningTo.set(next);
        page.set(next);
        scrollTo(pager, next * step, 0, true);
        scheduleOnRN(turnTick);
      }
    } else {
      dwell.set(0);
    }

    // Near the top or bottom, the column under the card scrolls by itself.
    const column = heldColumn(at.x, pagerX.get(), page.get(), inView, PAD, columnWidth, gap, count, target.get().column);
    // With the bin there, the column scrolls down just above it.
    const listEnd = canBin.get() ? binTop(height, bottomInset) : height - bottomInset;
    const ySpeed = armed.get() ? edgeSpeed(at.y, 0, listEnd, AUTOSCROLL_EDGE, AUTOSCROLL_SPEED) : 0;
    if (ySpeed !== 0) {
      const from = scrolls.get()[column] ?? 0;
      const to = Math.max(0, Math.min(maxScrolls.get()[column] ?? 0, from + ySpeed * dt));
      if (to !== from) {
        scrolls.modify((list) => {
          'worklet';
          list[column] = to;
          return list;
        });
        scrollRequest.set({ column, y: to });
      }
    }

    // The gap goes where the card's middle is, among the cards as they stand with the gap where
    // it is now (so going back needs crossing a card again, and the gap never flickers).
    const aimedNow = target.get();
    const { others } = stackColumn(order.get()[column] ?? [], heights.get(), active.id, aimedNow.column === column ? aimedNow.index : null, active.height, listTop, CARD_GAP);
    const middle = at.y - active.grabY + active.height / 2 + (scrolls.get()[column] ?? 0);
    const index = dropIndex(others, middle);
    const aimed = target.get();
    if (aimed.column !== column || aimed.index !== index) {
      target.set({ column, index });
      scheduleOnRN(moveSlot, column, index);
    }
  }, false);

  // Lifted: the copy grows and the haptic fires in the same frame.
  const heldId = held?.card.id;
  useEffect(() => {
    if (!heldId) return;
    frame.setActive(true);
    // Let go before React caught up: the drop is already on its way, don't lift again.
    if (!dropping.get()) {
      lift.set(reduced ? withTiming(1, { duration: 120 }) : withSpring(1, LIFT_SPRING));
      haptics.lift();
    }
    return () => {
      frame.setActive(false);
      // Let go (here or by `finish`): the UI thread may take the next card.
      drag.set(null);
      dropping.set(false);
    };
  }, [heldId, reduced, lift, frame, dropping, drag]);

  // Let go: the copy flies to the gap and settles, then the board takes the move. Cancelled by the
  // system (a call, Control Centre), the card goes back where it was instead.
  const release = (canceled: boolean) => {
    'worklet';
    const active = drag.get();
    if (!active || dropping.get()) return;
    dropping.set(true);
    if (!canceled && inBin.get()) {
      // Into the bin: the card shrinks and fades there, then `onDelete` asks.
      inBin.set(false);
      lift.set(withTiming(0, { duration: 160 }));
      binned.set(
        withTiming(1, { duration: reduced ? 100 : 180 }, () => {
          'worklet';
          scheduleOnRN(binDrop);
        }),
      );
      return;
    }
    inBin.set(false);
    hover.set(withTiming(0, { duration: 120 }));
    if (canceled) {
      target.set(active.from);
      scheduleOnRN(moveSlot, active.from.column, active.from.index);
    }
    const { column, index } = target.get();
    const { gapY } = stackColumn(order.get()[column] ?? [], heights.get(), active.id, index, active.height, listTop, CARD_GAP);
    // Aim at where the board will rest if it is still turning to this column.
    const turning = turningTo.get();
    const toX = PAD + column * step - (turning >= 0 ? turning * step : pagerX.get());
    const toY = gapY - (scrolls.get()[column] ?? 0);
    const settle = (finished?: boolean) => {
      'worklet';
      void finished;
      scheduleOnRN(land, column, index);
    };
    if (reduced) {
      floatX.set(withTiming(toX, { duration: 150 }));
      floatY.set(withTiming(toY, { duration: 150 }, settle));
      lift.set(withTiming(0, { duration: 150 }));
    } else {
      floatX.set(withSpring(toX, DROP_SPRING));
      floatY.set(withSpring(toY, DROP_SPRING, settle));
      lift.set(withSpring(0, DROP_SPRING));
    }
    if (!canceled) scheduleOnRN(dropTick);
  };

  const pan = usePanGesture({
    activateAfterLongPress: LIFT_DELAY,
    maxPointers: 1,
    onActivate: (event) => {
      'worklet';
      if (drag.get() || dropping.get()) return;
      const lists = order.get();
      const x = event.x + pagerX.get();
      const column = columnAt(x, PAD, columnWidth, gap, lists.length);
      // Only a column in view: on a phone the next one only peeks in.
      if (column < 0 || column < page.get() || column >= page.get() + inView) return;
      // Not on a column's header (several columns in view): under it the list may be scrolled.
      if (inView > 1 && event.y < COLUMN_HEADER) return;
      const y = event.y + (scrolls.get()[column] ?? 0);
      const { others } = stackColumn(lists[column] ?? [], heights.get(), null, null, 0, listTop, CARD_GAP);
      const box = hitCard(others, y);
      if (!box) return;
      const id = box.id;
      const grabX = x - PAD - column * step;
      const grabY = y - box.y;
      const from = { column, index: (lists[column] ?? []).indexOf(id) };
      drag.set({ id, height: box.h, grabX, grabY, from });
      finger.set({ x: event.x, y: event.y });
      liftedAt.set({ x: event.x, y: event.y });
      armed.set(false);
      floatX.set(event.x - grabX);
      floatY.set(event.y - grabY);
      target.set(from);
      tilt.set({ x: 0, v: 0 });
      speed.set(0);
      dwell.set(0);
      lift.set(0);
      binned.set(0);
      hover.set(0);
      inBin.set(false);
      scheduleOnRN(liftCard, id, box.h);
    },
    onUpdate: (event) => {
      'worklet';
      const active = drag.get();
      if (!active || dropping.get()) return;
      finger.set({ x: event.x, y: event.y });
      if (!armed.get()) {
        const start = liftedAt.get();
        if (Math.hypot(event.x - start.x, event.y - start.y) > ARM_DISTANCE) armed.set(true);
      }
      floatX.set(event.x - active.grabX);
      floatY.set(event.y - active.grabY);
      speed.set(event.velocityX);
      speedAge.set(0);
    },
    onDeactivate: (event) => {
      'worklet';
      release(event.canceled);
    },
    onFinalize: (event) => {
      'worklet';
      release(event.canceled);
    },
  });

  const floatStyle = useAnimatedStyle(() => {
    const amount = lift.get();
    const gone = binned.get();
    const over = hover.get();
    return {
      opacity: (1 - 0.55 * over) * (1 - gone),
      transform: [
        { translateX: floatX.get() },
        { translateY: floatY.get() },
        { scale: (reduced ? 1 : 1 + (LIFT_SCALE - 1) * amount) * (1 - 0.15 * over) * (1 - 0.45 * gone) },
        { rotateZ: `${tilt.get().x * Math.min(1, Math.max(0, amount))}deg` },
      ],
    };
  });
  // The bin turns red and grows a little while the card is over it.
  const binStyle = useAnimatedStyle(() => {
    const hot = inBin.get();
    return {
      borderColor: withTiming(hot ? colors.red : colors.glassLine, { duration: 120 }),
      transform: [{ scale: withSpring(hot ? 1.04 : 1, { stiffness: 400, damping: 26 }) }],
    };
  });
  const binGlow = useAnimatedStyle(() => ({ opacity: hover.get() }));
  const shadowStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, lift.get())) }));

  // An iPad shows several whole columns at once: all of them stay at full strength, and the board
  // stops at its last column instead of turning it to the left edge.
  const trailing = inView > 1 ? PAD : Math.max(PAD, size.width - PAD - columnWidth);
  const liftedColumn = held ? columns[held.from.column] : undefined;

  return (
    <GestureDetector gesture={pan}>
      <View
        style={{ flex: 1 }}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setSize({ width, height });
          area.set({ width, height });
        }}>
        {size.height > 0 ? (
          <Animated.ScrollView
            ref={pager}
            horizontal
            scrollEnabled={!held}
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={step}
            snapToAlignment="start"
            disableIntervalMomentum
            contentOffset={{ x: initial * step, y: 0 }}
            onLayout={() => {
              // Android and the web ignore `contentOffset`.
              if (initial > 0)
                scheduleOnUI(() => {
                  'worklet';
                  if (pagerX.get() === initial * step) scrollTo(pager, initial * step, 0, false);
                });
            }}
            onScroll={onPagerScroll}
            scrollEventThrottle={16}
            contentContainerStyle={{ paddingLeft: PAD, paddingRight: trailing, gap }}>
            {columns.map((column, index) => (
              <Column
                key={column.id}
                column={column}
                index={index}
                total={columns.length}
                width={columnWidth}
                height={size.height}
                step={step}
                inView={inView}
                pagerX={pagerX}
                dragging={held !== null}
                heldId={held?.card.id ?? null}
                landedId={landed}
                gapAt={held && slot?.column === index ? slot.index : null}
                gapHeight={held?.height ?? 0}
                bottomInset={bottomInset}
                refreshing={refreshing}
                onRefresh={onRefresh}
                renderCard={renderCard}
                emptyText={emptyText}
                heights={heights}
                scrolls={scrolls}
                maxScrolls={maxScrolls}
                scrollRequest={scrollRequest}
              />
            ))}
          </Animated.ScrollView>
        ) : null}

        {held && liftedColumn ? (
          <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: columnWidth, pointerEvents: 'none' }, floatStyle]}>
            <Animated.View
              style={[
                {
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  borderRadius: radius.lg,
                  borderCurve: 'continuous',
                  boxShadow: [
                    { offsetX: 0, offsetY: 22, blurRadius: 44, spreadDistance: -14, color: colors.shadow },
                    { offsetX: 0, offsetY: 6, blurRadius: 14, spreadDistance: -6, color: colors.shadow },
                  ],
                },
                shadowStyle,
              ]}
            />
            {renderLifted(held.card, liftedColumn)}
          </Animated.View>
        ) : null}

        {/* Over the held card, so it stays readable while the card goes into it. */}
        {held && onDelete ? (
          <Animated.View
            entering={FadeIn.duration(140)}
            exiting={FadeOut.duration(120)}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              {
                position: 'absolute',
                left: PAD,
                right: PAD,
                bottom: bottomInset + BIN_GAP,
                height: BIN_HEIGHT,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: space.sm,
                borderRadius: radius.lg,
                borderCurve: 'continuous',
                borderWidth: 1.5,
                borderStyle: 'dashed',
                backgroundColor: colors.s2,
                overflow: 'hidden',
                pointerEvents: 'none',
              },
              binStyle,
            ]}>
            <Animated.View style={[{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.redSoft }, binGlow]} />
            <Icon name="trash" size={20} color={colors.red} />
            <AppText variant="button" style={{ color: colors.red }}>
              Drop here to delete
            </AppText>
          </Animated.View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

type ColumnProps = {
  column: BoardColumnView;
  index: number;
  total: number;
  width: number;
  height: number;
  /** Column width plus the gap, and how far the board is turned: the column fades by its place. */
  step: number;
  /** How many whole columns fit across the board (1 on a phone, more on an iPad). */
  inView: number;
  pagerX: SharedValue<number>;
  dragging: boolean;
  /** The held card, folded away here if it is in this column. */
  heldId: string | null;
  landedId: string | null;
  /** Where the gap is in this column (among the other cards), or null. */
  gapAt: number | null;
  gapHeight: number;
  bottomInset: number;
  refreshing: boolean;
  onRefresh: () => void;
  renderCard: (card: BoardCard, column: BoardColumnView) => ReactNode;
  emptyText: (column: BoardColumnView) => string;
  heights: SharedValue<Record<string, number>>;
  scrolls: SharedValue<number[]>;
  maxScrolls: SharedValue<number[]>;
  scrollRequest: SharedValue<{ column: number; y: number } | null>;
};

/** One column: its own list, so a long column never leaves a short one scrolled out of sight. */
const Column = memo(function Column({ column, index, total, width, height, step, inView, pagerX, dragging, heldId, landedId, gapAt, gapHeight, bottomInset, refreshing, onRefresh, renderCard, emptyText, heights, scrolls, maxScrolls, scrollRequest }: ColumnProps) {
  const list = useAnimatedRef<Animated.ScrollView>();
  const viewport = useRef(0);
  const content = useRef(0);
  const items = useMemo(() => columnItems(column.cards, heldId, gapAt), [column.cards, heldId, gapAt]);

  // In view: full strength. The next column peeks in dimmed on the right; the one before fades
  // out as it leaves, so no sliver of it shows at the left edge.
  const fade = useAnimatedStyle(() => {
    const offset = index * step - pagerX.get();
    const past = offset - (inView - 1) * step;
    return { opacity: past >= 0 ? interpolate(past, [0, step], [1, 0.45], 'clamp') : offset >= 0 ? 1 : interpolate(offset, [-step * 0.6, 0], [0, 1], 'clamp') };
  });

  const onScroll = useAnimatedScrollHandler(
    (event) => {
      scrolls.modify((all) => {
        'worklet';
        all[index] = event.contentOffset.y;
        return all;
      });
    },
    [index],
  );
  useAnimatedReaction(
    () => scrollRequest.get(),
    (request) => {
      if (request && request.column === index) scrollTo(list, 0, request.y, false);
    },
    [index],
  );

  function measured() {
    const max = Math.max(0, content.current - viewport.current);
    maxScrolls.modify((all) => {
      'worklet';
      all[index] = max;
      return all;
    });
  }

  // Only heights are kept: where each card is follows from them (`stackColumn`).
  function measure(id: string, layout: LayoutRectangle) {
    const h = layout.height;
    heights.modify((all) => {
      'worklet';
      all[id] = h;
      return all;
    });
  }

  return (
    <Animated.View style={[{ width, height }, fade]}>
      {inView > 1 ? (
        <View accessibilityRole="header" style={{ height: COLUMN_HEADER, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: 2 }}>
          <AppText variant="headline" numberOfLines={1} style={{ flexShrink: 1 }}>
            {column.name}
          </AppText>
          <AppText variant="meta" style={{ color: colors.mu2 }}>
            {column.cards.length}
          </AppText>
        </View>
      ) : null}
      <Animated.ScrollView
        ref={list}
        style={{ flex: 1 }}
        scrollEnabled={!dragging}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onLayout={(event) => {
          viewport.current = event.nativeEvent.layout.height;
          measured();
        }}
        onContentSizeChange={(_width, contentHeight) => {
          content.current = contentHeight;
          measured();
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.tx2} />}
        contentContainerStyle={{ paddingTop: LIST_TOP, paddingBottom: bottomInset + space.xl }}>
        {items.map((item) =>
          item.kind === 'gap' ? (
            <Animated.View key="__gap" layout={MAKE_ROOM} style={{ marginBottom: CARD_GAP }}>
              <Gap height={gapHeight} />
            </Animated.View>
          ) : (
            // The held card stays mounted (same element, folded to nothing): it is the view the
            // finger is on, and the touch must keep going.
            <Animated.View
              key={item.card.id}
              layout={item.held || item.card.id === landedId ? undefined : MAKE_ROOM}
              style={item.held ? { height: 0, overflow: 'hidden', opacity: 0 } : { marginBottom: CARD_GAP }}
              onLayout={item.held ? undefined : (event) => measure(item.card.id, event.nativeEvent.layout)}>
              {renderCard(item.card, column)}
            </Animated.View>
          ),
        )}
        {!items.some((item) => item.kind === 'gap' || !item.held) ? (
          <AppText variant="callout" style={{ color: colors.mu, paddingVertical: space.lg, paddingHorizontal: 2 }}>
            {emptyText(column)}
          </AppText>
        ) : null}
        {inView > 1 ? null : <Dots count={total} current={index} />}
      </Animated.ScrollView>
    </Animated.View>
  );
});

/** Where the held card will land: a dashed outline the size of the card. */
function Gap({ height }: { height: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height, borderRadius: radius.lg, borderCurve: 'continuous', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.glassLine }}
    />
  );
}

/** Which column this is, as in the mockup: one dot per column, the long one for this. */
function Dots({ count, current }: { count: number; current: number }) {
  if (count < 2) return null;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: space.lg }}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={{ width: index === current ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: index === current ? colors.tx : colors.s3 }} />
      ))}
    </View>
  );
}
