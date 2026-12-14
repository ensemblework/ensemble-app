import type { ReactNode } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { Tag, type TagTone } from '@/components/tag';
import { colors } from '@/theme';

type Props = {
  icon: IconName;
  /** Drawn instead of the icon, 16 pt (a model's vendor logo). */
  leading?: ReactNode;
  label: string;
  value?: string;
  tag?: string;
  tagTone?: TagTone;
  trailing?: ReactNode;
};

/** A page property: icon, label, then a value or a single tag. */
export function PropertyRow({ icon, leading, label, value, tag, tagTone = 'blue', trailing }: Props) {
  return (
    <View style={{ minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
      <View style={{ width: 120, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {leading ?? <Icon name={icon} size={16} color={colors.mu2} />}
        <AppText variant="property" style={{ color: colors.mu }} numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
        {tag ? <Tag label={tag} tone={tagTone} /> : null}
        {value ? (
          <AppText variant="property" numberOfLines={1}>
            {value}
          </AppText>
        ) : null}
        {trailing}
      </View>
    </View>
  );
}
