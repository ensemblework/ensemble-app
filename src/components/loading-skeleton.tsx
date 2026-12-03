import { useEffect } from 'react';
import { View, type DimensionValue } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { colors, radius } from '@/theme';

type Props = {
  height: number;
  width?: DimensionValue;
  radius?: number;
};

/** A pulsing block while a list or a card is loading. */
export function LoadingSkeleton({ height, width = '100%', radius: corner = radius.sm }: Props) {
  const opacity = useSharedValue(0.45);
  useEffect(() => {
    opacity.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }), -1, true));
  }, [opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View
      accessibilityLabel="Loading"
      style={[{ height, width, borderRadius: corner, backgroundColor: colors.s2, borderCurve: 'continuous' }, pulse]}
    />
  );
}

/** Three list-shaped skeletons. */
export function LoadingRows() {
  return (
    <View style={{ gap: 14 }}>
      {[0, 1, 2].map((row) => (
        <View key={row} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <LoadingSkeleton height={52} width={52} radius={26} />
          <View style={{ flex: 1, gap: 8 }}>
            <LoadingSkeleton height={14} width="70%" />
            <LoadingSkeleton height={12} width="46%" />
          </View>
        </View>
      ))}
    </View>
  );
}
