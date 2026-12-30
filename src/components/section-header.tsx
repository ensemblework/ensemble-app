import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { withHaptic } from '@/components/haptic-press';
import { pressFeedback } from '@/components/press-feedback';
import { colors, space } from '@/theme';

type Props = {
  title: string;
  /** Optional right-hand link, e.g. "Pin to Today", "Next 3", "08:00". */
  action?: string;
  onActionPress?: () => void;
  /** A small chevron after the action, when it opens another screen ("Runs ›", "Recap ›"). */
  chevron?: boolean;
  /** Amber title for the "Needs you" group only. */
  tone?: 'default' | 'amber';
  /** A small line icon before the title, in a soft colour (Today's sections). Never amber or orange. */
  icon?: IconName;
  iconColor?: string;
};

/** Uppercase section label with an optional muted link on the right. */
export function SectionHeader({ title, action, onActionPress, chevron, tone = 'default', icon, iconColor }: Props) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.screen, paddingTop: space.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        {icon ? <Icon name={icon} size={14} color={iconColor ?? colors.mu} /> : null}
        <AppText variant="section" accessibilityRole="header" style={tone === 'amber' ? { color: colors.amber } : null}>
          {title}
        </AppText>
      </View>
      {action ? (
        <Pressable
          onPress={withHaptic(onActionPress)}
          disabled={!onActionPress}
          hitSlop={8}
          accessibilityRole={onActionPress ? 'button' : undefined}
          style={(state) => [{ flexDirection: 'row', alignItems: 'center', gap: 3 }, pressFeedback(state)]}>
          <AppText variant="meta" style={{ fontSize: 15 }}>
            {action}
          </AppText>
          {chevron ? <Icon name="chevronRight" size={12} color={colors.mu} /> : null}
        </Pressable>
      ) : null}
    </View>
  );
}
