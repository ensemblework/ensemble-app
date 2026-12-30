import { Pressable } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { withHaptic } from '@/components/haptic-press';
import { pressFeedback } from '@/components/press-feedback';
import { colors, radius } from '@/theme';

type Props = {
  label: string;
  onPress?: () => void;
};

/** A link inside a message or a page. Opens outside the app. */
export function LinkChip({ label, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={withHaptic(onPress)}
      hitSlop={{ top: 12, bottom: 12, left: 4, right: 4 }}
      style={(state) => [
        {
          flexShrink: 1,
          maxWidth: '100%',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          alignSelf: 'flex-start',
          backgroundColor: colors.inlineChip,
          borderRadius: radius.link,
          paddingLeft: 6,
          paddingRight: 8,
          paddingVertical: 1,
          borderCurve: 'continuous',
        },
        pressFeedback(state),
      ]}>
      <Icon name="globe" size={13} color={colors.mu} />
      <AppText variant="mono" numberOfLines={1} style={{ flexShrink: 1 }}>
        {label}
      </AppText>
    </Pressable>
  );
}
