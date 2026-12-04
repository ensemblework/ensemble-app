import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme';

const canUseLiquidGlass = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

type Props = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Pressable glass reacts to touch on iOS 26. */
  interactive?: boolean;
  /**
   * `raised` is the card fill (s1). `glass` is the translucent capsule fill
   * from the mockups, used when liquid glass is unavailable.
   */
  fill?: 'raised' | 'glass';
};

/**
 * The floating "glass" look from the designs (round buttons, header capsules,
 * the search capsule). iOS 26: real liquid glass. Older iOS: blur.
 * Android: a translucent fill with a hairline edge, as in the mockups.
 */
export function GlassSurface({ children, style, interactive, fill = 'raised' }: Props) {
  if (canUseLiquidGlass) {
    return (
      <GlassView isInteractive={interactive} glassEffectStyle="regular" style={[{ overflow: 'hidden' }, style]}>
        {children}
      </GlassView>
    );
  }
  if (process.env.EXPO_OS === 'ios') {
    return (
      <BlurView tint="systemUltraThinMaterialDark" intensity={80} style={[{ overflow: 'hidden', borderWidth: 1, borderColor: colors.glassLine }, style]}>
        {children}
      </BlurView>
    );
  }
  return (
    <View
      style={[
        {
          overflow: 'hidden',
          backgroundColor: fill === 'glass' ? colors.glass : colors.s1,
          borderWidth: 1,
          borderColor: colors.glassLine,
          borderCurve: 'continuous',
        },
        style,
      ]}>
      {children}
    </View>
  );
}
