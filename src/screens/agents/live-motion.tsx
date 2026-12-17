import { useEffect, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeInDown, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { colors, radius } from '@/theme';

/**
 * Small, quiet motion that says an agent is alive: a ring that breathes out
 * of a working agent's status dot, a dot that pulses beside "Working", and
 * the slide and glow a thread arrives with. Each stays still when the system's
 * Reduce Motion is on.
 */

/** One breath of the live ring or dot (ms). */
const BREATH_MS = 1600;

function useBreath(): ReturnType<typeof useSharedValue<number>> {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    progress.set(withRepeat(withTiming(1, { duration: BREATH_MS, easing: Easing.out(Easing.quad) }), -1, false));
  }, [progress, reduced]);
  return progress;
}

/**
 * A ring that grows out of a status dot and fades, again and again. `size`
 * is the dot's size; place it where the dot is (`AgentMark` does).
 */
export function PulseRing({ size, color = colors.blue, style }: { size: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const progress = useBreath();
  const ring = useAnimatedStyle(() => ({ opacity: interpolate(progress.get(), [0, 1], [0.55, 0]), transform: [{ scale: interpolate(progress.get(), [0, 1], [1, 2.3]) }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: color }, style, ring]} />;
}

/** A small dot that pulses: before "Working" in the filter and in a thread's live chip. */
export function LiveDot({ color = colors.blue, size = 7 }: { color?: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <PulseRing size={size} color={color} />
      <View style={{ width: size, height: size, borderRadius: radius.capsule, backgroundColor: color }} />
    </View>
  );
}

/**
 * A thread that just arrived (`useIsFresh`): it slides up into place and its
 * row glows softly, then settles. Anything else renders as is, so a recycled
 * list row never replays it.
 */
export function Arrival({ fresh, children, style }: { fresh: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  if (!fresh) return <View style={style}>{children}</View>;
  return <FreshArrival style={style}>{children}</FreshArrival>;
}

function FreshArrival({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const glow = useSharedValue(reduced ? 0 : 1);
  useEffect(() => {
    if (!reduced) glow.set(withTiming(0, { duration: 2200, easing: Easing.in(Easing.quad) }));
  }, [glow, reduced]);
  const wash = useAnimatedStyle(() => ({ opacity: glow.get() }));
  return (
    <Animated.View entering={reduced ? undefined : FadeInDown.duration(360).easing(Easing.out(Easing.cubic))} style={style}>
      <Animated.View
        pointerEvents="none"
        style={[{ position: 'absolute', top: 0, bottom: 0, left: -8, right: -8, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.arrivalGlow }, wash]}
      />
      {children}
    </Animated.View>
  );
}
