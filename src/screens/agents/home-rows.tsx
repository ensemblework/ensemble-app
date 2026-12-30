import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { Easing, interpolate, interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import type { ThreadSummary } from '@/api/hub/threads';
import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, radius, space, type } from '@/theme';
import { haptics } from '@/utils/haptics';
import { relativeTime } from '@/utils/relative-time';

import { AgentMark } from './agent-mark';
import { useIsFresh } from './fresh-threads';
import { Arrival, LiveDot } from './live-motion';
import { binWords, rowStatus, rowSubtitle, type HomeFilter } from './thread-model';

/** A thread's row on its card: a little shorter than a loose list row, as the logo is smaller. */
const ROW_HEIGHT = 66;

/** Where a row sits in its group's card: the card's corners and edges follow it. */
export type CardPos = 'first' | 'middle' | 'last' | 'only';

/** The group's card corners. */
const CARD_RADIUS = radius.lg;

/**
 * One row's slice of its group's card. A group's rows (Needs you, Pinned, a
 * project, a folder) sit together on one raised card, with a hairline between
 * them from the text's edge, rather than loose on the black. The card is drawn
 * row by row so the list stays one recycled list: each slice draws its sides,
 * and the first and last their rounded ends. Needs you's card has an amber edge.
 */
export function CardCell({ pos, tone = 'muted', lineInset = 0, children }: { pos: CardPos; tone?: 'amber' | 'muted'; lineInset?: number; children: ReactNode }) {
  const top = pos === 'first' || pos === 'only';
  const bottom = pos === 'last' || pos === 'only';
  const edge: ViewStyle = {
    backgroundColor: colors.s1,
    borderColor: tone === 'amber' ? colors.amberLine : colors.line,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopWidth: top ? 1 : 0,
    borderBottomWidth: bottom ? 1 : 0,
    borderTopLeftRadius: top ? CARD_RADIUS : 0,
    borderTopRightRadius: top ? CARD_RADIUS : 0,
    borderBottomLeftRadius: bottom ? CARD_RADIUS : 0,
    borderBottomRightRadius: bottom ? CARD_RADIUS : 0,
    borderCurve: 'continuous',
    overflow: 'hidden',
  };
  return (
    <View style={edge}>
      {top ? null : <View style={{ height: StyleSheet.hairlineWidth, marginLeft: lineInset, backgroundColor: colors.line }} />}
      {children}
    </View>
  );
}

/** Where a card's hairline starts: past the agent's logo, under the row's words. */
export const CARD_LINE_INSET = 14 + 44 + 12;

/**
 * A thread on Agents home: the agent's logo with its status dot, the title,
 * how it stands, and the time. A white dot marks a thread that finished
 * since it was last opened. Long-press for its actions (rename, pin, move
 * to a project, stop, delete). A thread its agent started sits under it,
 * indented and smaller.
 */
export function ThreadRow({
  thread,
  unread,
  withPlace,
  child = false,
  selected = false,
  onPress,
  onLongPress,
}: {
  thread: ThreadSummary;
  unread: boolean;
  withPlace: boolean;
  child?: boolean;
  /** On an iPad: this thread is open beside the list. */
  selected?: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const subtitle = rowSubtitle(thread, withPlace);
  const time = relativeTime(thread.updatedAt);
  // A thread that just appeared (one you started, or one its agent started under it) slides in with a glow.
  const fresh = useIsFresh(thread.id);
  return (
    <Arrival fresh={fresh}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[thread.title, unread ? 'unread' : null, subtitle, time].filter(Boolean).join(', ')}
        accessibilityHint="Opens the thread. Long press for more"
        accessibilityState={{ selected }}
        accessibilityActions={[{ name: 'longpress', label: 'Thread actions' }]}
        onAccessibilityAction={onLongPress}
        onPress={onPress}
        delayLongPress={350}
        onLongPress={() => {
          haptics.lift();
          onLongPress();
        }}
        // On its group's card: pressed, or open beside the list, the row's slice of the card lights up.
        style={({ pressed }) => ({
          minHeight: child ? 56 : ROW_HEIGHT,
          flexDirection: 'row',
          alignItems: 'center',
          gap: child ? 10 : 12,
          paddingLeft: child ? 14 + 30 : 14,
          paddingRight: 14,
          // Opaque, the card's own colour: a swipe slides the row over its actions, which must not show through.
          backgroundColor: selected ? colors.s3 : pressed ? colors.s2 : colors.s1,
        })}>
        {child ? (
          <View style={{ position: 'absolute', left: 14 + 21, top: 0, bottom: '50%', width: 9, borderLeftWidth: 1.5, borderBottomWidth: 1.5, borderBottomLeftRadius: 8, borderColor: colors.s3 }} />
        ) : null}
        <AgentMark engine={thread.last?.engine} size={child ? 30 : 44} status={rowStatus(thread.last?.status)} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <AppText variant={child ? 'headline' : 'rowTitle'} numberOfLines={1} style={{ flex: 1 }}>
              {thread.title}
            </AppText>
            {unread ? <View accessibilityElementsHidden style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.tx }} /> : null}
            <AppText variant="caption" color="mu2">
              {time}
            </AppText>
          </View>
          <AppText variant="rowPreview" numberOfLines={1} style={{ color: colors.mu }}>
            {subtitle}
          </AppText>
        </View>
      </Pressable>
    </Arrival>
  );
}

/** One action under a row, shown by a swipe: Pin from the left, Delete or Stop from the right. */
export type SwipeAction = { label: string; icon: IconName; tone: 'blue' | 'red' | 'muted'; onPress: () => void };

/** How wide an action is under the row. */
const ACTION_WIDTH = 84;

/**
 * A row that swipes, as Mail's and Messages' do. Pull it right for its left
 * action (Pin), left for its right action (Delete, or Stop while the agent
 * works). It ticks the moment it has gone far enough to stay open, and the
 * action's icon grows in as it shows. Tap the action to do it, or swipe back.
 * The long-press menu still has every action, and VoiceOver uses that.
 */
export function SwipeRow({ left, right, children }: { left?: SwipeAction; right?: SwipeAction; children: ReactNode }) {
  const swipe = useRef<SwipeableMethods>(null);
  const close = () => swipe.current?.close();
  return (
    <ReanimatedSwipeable
      ref={swipe}
      friction={1.4}
      leftThreshold={ACTION_WIDTH * 0.55}
      rightThreshold={ACTION_WIDTH * 0.55}
      overshootLeft={false}
      overshootRight={false}
      onSwipeableWillOpen={() => haptics.tick()}
      renderLeftActions={left ? (progress) => <SwipeButton action={left} progress={progress} onDone={close} /> : undefined}
      renderRightActions={right ? (progress) => <SwipeButton action={right} progress={progress} onDone={close} /> : undefined}>
      {children}
    </ReanimatedSwipeable>
  );
}

const SWIPE_TONES = { blue: colors.blue, red: colors.red, muted: colors.s3 } as const;

function SwipeButton({ action, progress, onDone }: { action: SwipeAction; progress: SharedValue<number>; onDone: () => void }) {
  const grow = useAnimatedStyle(() => ({ opacity: interpolate(progress.get(), [0, 0.6, 1], [0, 0.8, 1]), transform: [{ scale: interpolate(progress.get(), [0, 1], [0.6, 1], 'clamp') }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={action.label}
      onPress={() => {
        onDone();
        action.onPress();
      }}
      style={({ pressed }) => ({ width: ACTION_WIDTH, alignItems: 'center', justifyContent: 'center', backgroundColor: SWIPE_TONES[action.tone], opacity: pressed ? 0.75 : 1 })}>
      <Animated.View style={[{ alignItems: 'center', gap: 4 }, grow]}>
        <Icon name={action.icon} size={20} color={action.tone === 'muted' ? colors.tx : colors.onTint} />
        <AppText variant="caption" style={{ color: action.tone === 'muted' ? colors.tx : colors.onTint, fontWeight: '600' }}>
          {action.label}
        </AppText>
      </Animated.View>
    </Pressable>
  );
}

/** A thread in the Bin: when it was deleted and when it goes. Tap for Restore or Delete for good. */
export function BinRow({ thread, onPress }: { thread: ThreadSummary; onPress: () => void }) {
  const words = binWords(thread);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${thread.title}, ${words}`}
      accessibilityHint="Restore it, or delete it for good"
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => ({ minHeight: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
      <View style={{ opacity: 0.55 }}>
        <AgentMark engine={thread.last?.engine} size={44} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="rowTitle" numberOfLines={1} style={{ color: colors.tx2 }}>
          {thread.title}
        </AppText>
        <AppText variant="rowPreview" numberOfLines={1} style={{ color: colors.mu }}>
          {words}
        </AppText>
      </View>
      <Icon name="restore" size={18} color={colors.mu} />
    </Pressable>
  );
}

/** PINNED / a project / a folder / NO FOLDER, with the count; a folder's path under it. Needs you opens Needs me. */
export function GroupHeader({ title, count, tone, detail, icon, onPress }: { title: string; count: number; tone: 'amber' | 'muted'; detail?: string | null; icon?: 'folder' | 'pin' | 'files' | null; onPress?: () => void }) {
  const amber = tone === 'amber';
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'header'}
      accessibilityLabel={onPress ? `${title}, ${count}. Open Needs me` : `${title}${detail ? `, ${detail}` : ''}, ${count}`}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md, paddingTop: space.xxl, paddingBottom: space.sm, paddingHorizontal: 4, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {icon ? <Icon name={icon} size={12} color={colors.mu} /> : null}
          <AppText variant="section" numberOfLines={1} style={[{ flexShrink: 1 }, amber ? { color: colors.amber } : null]}>
            {title}
          </AppText>
        </View>
        {detail ? (
          <AppText variant="caption" numberOfLines={1} style={{ color: colors.mu2 }}>
            {detail}
          </AppText>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <AppText variant="callout" style={{ color: amber ? colors.amber : colors.mu2 }}>
          {count}
        </AppText>
        {onPress ? <Icon name="chevronRight" size={13} color={colors.mu} /> : null}
      </View>
    </Pressable>
  );
}

/** "Show 4 more" under a long group. */
export function ShowMoreRow({ count, onPress }: { count: number; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => ({ height: 46, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: CARD_LINE_INSET, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
      <AppText variant="callout" style={{ color: colors.mu }}>{`Show ${count} more`}</AppText>
      <Icon name="chevronDown" size={13} color={colors.mu} />
    </Pressable>
  );
}

export type HomeView = HomeFilter | 'bin';

const FILTERS: { key: HomeView; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'working', label: 'Working' },
  { key: 'unread', label: 'Unread' },
  { key: 'bin', label: 'Bin' },
];

/** All · Working · Unread · Bin, under the title. */
export function FilterPills({ selected, counts, onPick }: { selected: HomeView; counts: Partial<Record<HomeView, number>>; onPick: (view: HomeView) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: space.sm }}>
      {FILTERS.map((filter) => (
        <FilterPill
          key={filter.key}
          label={filter.label}
          on={filter.key === selected}
          count={counts[filter.key]}
          live={filter.key === 'working'}
          onPress={() => {
            if (filter.key !== selected) haptics.select();
            onPick(filter.key);
          }}
        />
      ))}
    </View>
  );
}

/** How long a pill takes to light up or go dark (ms). */
const PILL_MS = 200;

/**
 * One filter. The chosen one fills light; picking another fades the fill
 * across rather than switching at once, and a pressed pill gives a little,
 * as Chats' pills do. Still under Reduce Motion.
 */
function FilterPill({ label, on, count, live, onPress }: { label: string; on: boolean; count?: number; live: boolean; onPress: () => void }) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    progress.set(reduced ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: PILL_MS, easing: Easing.out(Easing.cubic) }));
  }, [on, progress, reduced]);
  const fill = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.get(), [0, 1], [colors.s1, colors.buttonLight]),
    borderColor: interpolateColor(progress.get(), [0, 1], [colors.line, colors.buttonLight]),
  }));
  const word = useAnimatedStyle(() => ({ color: interpolateColor(progress.get(), [0, 1], [colors.tx2, colors.buttonLightText]) }));
  const number = useAnimatedStyle(() => ({ color: interpolateColor(progress.get(), [0, 1], [colors.mu2, colors.buttonLightText]) }));
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={count ? `${label}, ${count}` : label}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => ({ transform: [{ scale: pressed && !reduced ? 0.95 : 1 }] })}>
      <Animated.View style={[{ height: 32, paddingHorizontal: 13, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }, fill]}>
        {/* Working pulses while any agent works, so the count reads as live. */}
        {live && count ? <LiveDot /> : null}
        <Animated.Text style={[type.filterLabel, word]}>{label}</Animated.Text>
        {count ? <Animated.Text style={[type.filterLabel, number]}>{count}</Animated.Text> : null}
      </Animated.View>
    </Pressable>
  );
}

/** "Moved to the Bin. Undo", for a few seconds after a delete. */
export function UndoBar({ text, bottom, onUndo }: { text: string; bottom: number; onUndo: () => void }) {
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 14, right: 14, bottom }}>
      <View
        accessibilityLiveRegion="polite"
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingLeft: space.lg, paddingRight: 6, borderRadius: radius.capsule, backgroundColor: colors.s2, borderWidth: 1, borderColor: colors.glassLine, boxShadow: `0 10px 30px ${colors.shadow}` }}>
        <AppText variant="callout" numberOfLines={1} style={{ flex: 1, color: colors.tx }}>
          {text}
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptics.tap();
            onUndo();
          }}
          style={{ height: 36, paddingHorizontal: 14, borderRadius: radius.capsule, justifyContent: 'center', backgroundColor: colors.buttonLight }}>
          <AppText variant="caption" style={{ color: colors.buttonLightText, fontWeight: '600' }}>
            Undo
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}
