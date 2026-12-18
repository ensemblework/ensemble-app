import { useEffect, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { TONES, type Tone } from '@/screens/today/tones';
import { colors, space } from '@/theme';
import { haptics } from '@/utils/haptics';

type HeaderProps = {
  title: string;
  /** A small line icon before the title, in the section's soft colour (as Today's labels). */
  icon?: IconName;
  tone?: Tone;
  open: boolean;
  onToggle: () => void;
  /** A count or short note on the right ("4", "6 files"). */
  note?: string;
  /** Shown under the title while folded, so a folded section still says what is in it. */
  summary?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * A section label that folds its section: the icon, the uppercase title, a
 * note, and a chevron that turns as it opens. The whole row is the button
 * (44 pt at least), so it is easy to hit with a thumb.
 */
export function FoldHeader({ title, icon, tone = 'neutral', open, onToggle, note, summary, style }: HeaderProps) {
  const reduced = useReducedMotion();
  const turn = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    turn.set(reduced ? (open ? 1 : 0) : withTiming(open ? 1 : 0, { duration: 200, easing: Easing.out(Easing.cubic) }));
  }, [open, reduced, turn]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${(turn.get() - 1) * 90}deg` }] }));
  const accent = TONES[tone].color;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, note, open ? null : summary].filter(Boolean).join(', ')}
      accessibilityHint={open ? 'Folds this section' : 'Shows this section'}
      accessibilityState={{ expanded: open }}
      hitSlop={4}
      onPress={() => {
        haptics.select();
        onToggle();
      }}
      style={({ pressed }) => [
        { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: space.xl, paddingHorizontal: 2, opacity: pressed ? 0.6 : 1 },
        style,
      ]}>
      {icon ? <Icon name={icon} size={14} color={accent} /> : null}
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="section" accessibilityRole="header" numberOfLines={1}>
          {title}
        </AppText>
        {!open && summary ? (
          <AppText variant="caption" style={{ color: colors.mu2 }} numberOfLines={1}>
            {summary}
          </AppText>
        ) : null}
      </View>
      {note ? (
        <AppText variant="caption" style={{ color: colors.mu2, fontVariant: ['tabular-nums'] }}>
          {note}
        </AppText>
      ) : null}
      <Animated.View style={chevron}>
        <Icon name="chevronDown" size={15} color={colors.mu} />
      </Animated.View>
    </Pressable>
  );
}

/** The folding part under a `FoldHeader`: fades in when opened, out when folded. */
export function FoldBody({ open, children }: { open: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  if (!open) return null;
  return (
    <Animated.View entering={reduced ? undefined : FadeIn.duration(180)} exiting={reduced ? undefined : FadeOut.duration(120)}>
      {children}
    </Animated.View>
  );
}
