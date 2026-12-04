import * as Haptics from 'expo-haptics';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, radius } from '@/theme';

/** Heights and type from the mockups: `.pill.sm` (Triage), `.nmc .btns .pill` (a Needs me card), the detail's bottom bar. */
const SIZES = {
  sm: { height: 32, paddingHorizontal: 14, fontSize: 13.5 },
  md: { height: 42, paddingHorizontal: 15, fontSize: 15 },
  chip: { height: 34, paddingHorizontal: 15, fontSize: 14 },
  lg: { height: 52, paddingHorizontal: 20, fontSize: 16 },
} as const;

type Props = {
  label: string;
  onPress?: () => void;
  /** `light`: the main action (Allow, Apply, Add to board). `dark`: the other one. */
  tone?: 'light' | 'dark';
  size?: keyof typeof SIZES;
  /** Share the row with the other button. */
  grow?: boolean;
  disabled?: boolean;
  /** Spoken instead of the label, when the label alone is unclear ("Allow Test reply working"). */
  accessibilityLabel?: string;
  /** Selected, for an option picked in a multi-select question. */
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** A capsule button for Today's triage and Needs me answers. Not orange: orange is send and stop only. */
export function PillButton({ label, onPress, tone = 'dark', size = 'md', grow, disabled, accessibilityLabel, selected, style }: Props) {
  const metrics = SIZES[size];
  const light = tone === 'light' || selected;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: Boolean(disabled), selected }}
      disabled={disabled}
      hitSlop={size === 'sm' ? 6 : 0}
      onPress={() => {
        if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
        onPress?.();
      }}
      style={({ pressed }) => [
        {
          flex: grow ? 1 : undefined,
          height: metrics.height,
          paddingHorizontal: metrics.paddingHorizontal,
          borderRadius: radius.capsule,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: light ? colors.buttonLight : colors.s2,
          opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
          borderCurve: 'continuous',
        },
        style,
      ]}>
      <AppText numberOfLines={1} style={{ fontSize: metrics.fontSize, fontWeight: '600', color: light ? colors.buttonLightText : colors.tx }}>
        {label}
      </AppText>
    </Pressable>
  );
}
