import * as Haptics from 'expo-haptics';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, radius, type TypeVariant } from '@/theme';

/** Heights and type from the mockups: `.pill.sm` (Triage), `.chips span` (options), `.nmc .btns .pill` (a card), the detail's bottom bar. */
const SIZES: Record<'sm' | 'chip' | 'md' | 'lg', { minHeight: number; paddingHorizontal: number; variant: TypeVariant }> = {
  sm: { minHeight: 32, paddingHorizontal: 14, variant: 'chipTitle' },
  chip: { minHeight: 34, paddingHorizontal: 15, variant: 'chipTitle' },
  md: { minHeight: 42, paddingHorizontal: 15, variant: 'callout' },
  lg: { minHeight: 52, paddingHorizontal: 20, variant: 'body' },
};

type Props = {
  label: string;
  onPress?: () => void;
  /** `light`: the main action (Allow, Apply, Add to board). `dark`: the other one. */
  tone?: 'light' | 'dark';
  size?: keyof typeof SIZES;
  /** Share the row with the other button. */
  grow?: boolean;
  disabled?: boolean;
  /** Spoken instead of the label, when the label alone is unclear ("Allow: Test reply working"). */
  accessibilityLabel?: string;
  /** Selected, for an option picked in a multi-select question. */
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * A capsule button for Today's triage and Needs me answers. Not orange: orange
 * is send and stop only. It grows with Dynamic Type instead of clipping.
 */
export function PillButton({ label, onPress, tone = 'dark', size = 'md', grow, disabled, accessibilityLabel, selected, style }: Props) {
  const metrics = SIZES[size];
  const light = tone === 'light' || selected;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: Boolean(disabled), selected }}
      disabled={disabled}
      // Touch targets reach 44 pt even on the 32 and 34 pt pills.
      hitSlop={Math.max(0, Math.ceil((44 - metrics.minHeight) / 2))}
      onPress={() => {
        if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
        onPress?.();
      }}
      style={({ pressed }) => [
        {
          flex: grow ? 1 : undefined,
          minHeight: metrics.minHeight,
          paddingHorizontal: metrics.paddingHorizontal,
          paddingVertical: 6,
          borderRadius: radius.capsule,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: light ? colors.buttonLight : colors.s2,
          opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
          borderCurve: 'continuous',
        },
        style,
      ]}>
      <AppText variant={metrics.variant} style={{ fontWeight: '600', textAlign: 'center', color: light ? colors.buttonLightText : colors.tx }}>
        {label}
      </AppText>
    </Pressable>
  );
}
