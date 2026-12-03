import { Pressable } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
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
      onPress={onPress}
      style={{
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
      }}>
      <Icon name="globe" size={13} color={colors.mu} />
      <AppText variant="mono">
        {label}
      </AppText>
    </Pressable>
  );
}
