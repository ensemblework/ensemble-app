import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { withHaptic } from '@/components/haptic-press';
import { pressFeedback } from '@/components/press-feedback';
import { colors, radius, size } from '@/theme';

type Props = {
  /** Line icon. Pinned tiles never use emoji. Without one, the title sits at the bottom. */
  icon?: IconName;
  title: string;
  /** The icon in a soft tinted well (Today's pinned tiles), instead of a bare grey icon. */
  accent?: { color: string; wash: string };
  onPress?: () => void;
};

/** A pinned tile on Today. */
export function GlanceCard({ icon, title, accent, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={title}
      disabled={!onPress}
      onPress={withHaptic(onPress)}
      style={(state) => [
        {
          width: size.glanceWidth,
          height: size.glanceHeight,
          borderRadius: radius.pin,
          backgroundColor: colors.s1,
          borderWidth: 1,
          borderColor: colors.line,
          padding: 12,
          justifyContent: icon ? 'space-between' : 'flex-end',
          borderCurve: 'continuous',
        },
        pressFeedback(state),
      ]}>
      {icon && accent ? (
        <View style={{ width: 30, height: 30, borderRadius: radius.iconBox, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', backgroundColor: accent.wash }}>
          <Icon name={icon} size={17} color={accent.color} />
        </View>
      ) : icon ? (
        <Icon name={icon} size={20} color={colors.tx2} />
      ) : null}
      <AppText variant="chipTitle" numberOfLines={2}>
        {title}
      </AppText>
    </Pressable>
  );
}
