import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { pressFeedback } from '@/components/press-feedback';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

type Props = {
  label: string;
  /** Bold number in front of the label, as in the Today glance chips ("12 open"). */
  count?: number;
  selected?: boolean;
  tone?: 'default' | 'danger';
  /** A small coloured dot in front, so a row of chips reads at a glance (Today's glance). */
  dot?: string;
  onPress?: () => void;
};

/** Pill chip: Today glance chips and the All / Unread / Groups filters. */
export function Chip({ label, count, selected, tone = 'default', dot, onPress }: Props) {
  const textColor = selected ? '#000' : tone === 'danger' ? colors.red : colors.tx2;
  return (
    <Pressable
      onPress={
        onPress
          ? () => {
              haptics.select();
              onPress();
            }
          : undefined
      }
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={{ selected }}
      style={(state) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.xs,
          paddingHorizontal: space.lg,
          height: 40,
          borderRadius: radius.capsule,
          backgroundColor: selected ? colors.tx : colors.s1,
          borderWidth: 1,
          borderColor: tone === 'danger' && !selected ? 'rgba(240,113,107,0.25)' : colors.line,
        },
        pressFeedback(state),
      ]}>
      {dot ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot, marginRight: 2 }} /> : null}
      {count !== undefined ? (
        <AppText variant="headline" style={{ color: selected ? '#000' : tone === 'danger' ? colors.red : colors.tx, fontVariant: ['tabular-nums'] }}>
          {count}
        </AppText>
      ) : null}
      <AppText variant="callout" style={{ color: textColor }}>
        {label}
      </AppText>
    </Pressable>
  );
}
