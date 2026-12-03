import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, space } from '@/theme';

type Props = {
  title: string;
  /** Optional right-hand link, e.g. "Pin to Today", "Next 3", "08:00". */
  action?: string;
  onActionPress?: () => void;
  /** Amber title for the "Needs you" group only. */
  tone?: 'default' | 'amber';
};

/** Uppercase section label with an optional muted link on the right. */
export function SectionHeader({ title, action, onActionPress, tone = 'default' }: Props) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.screen, paddingTop: space.xl }}>
      <AppText variant="section" accessibilityRole="header" style={tone === 'amber' ? { color: colors.amber } : null}>
        {title}
      </AppText>
      {action ? (
        <Pressable onPress={onActionPress} disabled={!onActionPress} hitSlop={8}>
          <AppText variant="meta" style={{ fontSize: 15 }}>
            {action}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
