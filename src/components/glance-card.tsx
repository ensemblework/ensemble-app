import { Pressable } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { withHaptic } from '@/components/haptic-press';
import { colors, radius, size } from '@/theme';

type Props = {
  /** Line icon. Pinned tiles never use emoji. Without one, the title sits at the bottom. */
  icon?: IconName;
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
      onPress={withHaptic(onPress)}
      style={{
        width: size.glanceWidth,
        height: size.glanceHeight,
        borderRadius: radius.pin,
        backgroundColor: colors.s1,
        borderWidth: 1,
        borderColor: colors.line,
        padding: 12,
        justifyContent: icon ? 'space-between' : 'flex-end',
        borderCurve: 'continuous',
      }}>
      {icon ? <Icon name={icon} size={20} color={colors.tx2} /> : null}
      <AppText variant="chipTitle" numberOfLines={2}>
        {title}
      </AppText>
    </Pressable>
  );
}
