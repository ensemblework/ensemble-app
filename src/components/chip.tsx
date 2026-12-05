import { Pressable } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

type Props = {
  label: string;
  /** Bold number in front of the label, as in the Today glance chips ("12 open"). */
  count?: number;
  selected?: boolean;
  tone?: 'default' | 'danger';
  onPress?: () => void;
};

/** Pill chip: Today glance chips and the All / Unread / Groups filters. */
export function Chip({ label, count, selected, tone = 'default', onPress }: Props) {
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
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        paddingHorizontal: space.lg,
        height: 40,
        borderRadius: radius.capsule,
        backgroundColor: selected ? colors.tx : colors.s1,
        borderWidth: 1,
        borderColor: tone === 'danger' && !selected ? 'rgba(240,113,107,0.25)' : colors.line,
      }}>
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
