import { Link, type Href } from 'expo-router';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

export type ListLinkItem = {
  title: string;
  href: Href;
  icon?: IconName;
  detail?: string;
};

/** A grouped list of navigation rows (More, the account sheet, Settings groups). */
export function LinkList({ items }: { items: ListLinkItem[] }) {
  return (
    <View style={{ borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: colors.s1, overflow: 'hidden' }}>
      {items.map((item, i) => (
        <Link key={item.title} href={item.href} asChild>
          <Pressable
            accessibilityRole="button"
            onPress={haptics.tap}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.md,
              paddingHorizontal: space.lg,
              minHeight: 54,
              borderTopWidth: i === 0 ? 0 : 1,
              borderTopColor: colors.line,
              backgroundColor: pressed ? colors.s2 : 'transparent',
            })}>
            {item.icon ? <Icon name={item.icon} size={20} color={colors.tx2} /> : null}
            <AppText variant="body" style={{ flex: 1 }}>
              {item.title}
            </AppText>
            {item.detail ? <AppText variant="meta">{item.detail}</AppText> : null}
            <Icon name="chevronRight" size={14} color={colors.mu} />
          </Pressable>
        </Link>
      ))}
    </View>
  );
}
