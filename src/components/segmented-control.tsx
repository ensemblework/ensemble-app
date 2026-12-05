import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, radius, size } from '@/theme';
import { haptics } from '@/utils/haptics';

type Props = {
  values: readonly string[];
  selectedIndex: number;
  onChange?: (index: number) => void;
  /** Glass matches Node and the thread header. Solid matches a form. */
  variant?: 'glass' | 'solid';
};

/**
 * Segmented control drawn to the mockup (36 pt glass, or 44 pt solid).
 * The system control does not match those sizes, so this one is custom.
 */
export function SegmentedControl({ values, selectedIndex, onChange, variant = 'glass' }: Props) {
  const glass = variant === 'glass';
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        height: glass ? size.segmentGlass : size.segmentSolid,
        borderRadius: glass ? radius.lg : radius.md,
        padding: 3,
        backgroundColor: glass ? colors.segment : colors.s1,
        borderCurve: 'continuous',
      }}>
      {values.map((value, index) => {
        const selected = index === selectedIndex;
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={value}
            onPress={() => {
              if (index === selectedIndex) return;
              haptics.select();
              onChange?.(index);
            }}
            style={{
              flex: 1,
              borderRadius: glass ? (size.segmentGlass - 6) / 2 : radius.sm,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? (glass ? colors.segmentOn : colors.s3) : 'transparent',
              borderCurve: 'continuous',
            }}>
            <AppText variant="caption" style={{ color: selected ? colors.tx : colors.mu, fontWeight: '600' }}>
              {value}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
