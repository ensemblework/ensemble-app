import { Pressable } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, radius, size } from '@/theme';

type Props = {
  /** Line icon. Pinned tiles do not use emoji, even though the mockup draws one. */
  icon: IconName;
  title: string;
  onPress?: () => void;
};

/** A pinned tile on Today. */
export function GlanceCard({ icon, title, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={title}
      disabled={!onPress}
      onPress={onPress}
      style={{
        width: size.glanceWidth,
        height: size.glanceHeight,
        borderRadius: radius.pin,
        backgroundColor: colors.s1,
        borderWidth: 1,
        borderColor: colors.line,
        padding: 12,
        justifyContent: 'space-between',
        borderCurve: 'continuous',
      }}>
      <Icon name={icon} size={20} color={colors.tx2} />
      <AppText variant="chipTitle" numberOfLines={2}>
        {title}
      </AppText>
    </Pressable>
  );
}
