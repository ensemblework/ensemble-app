import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { colors, radius, size } from '@/theme';

type Props = {
  title: string;
  subtitle?: string;
  /** Amber only when the row is something that needs you. */
  subtitleTone?: 'muted' | 'amber';
  time?: string;
  badge?: number;
  leading?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  onPress?: () => void;
};

/** Agents and Node list row: avatar, title, preview, and a time, badge or action. */
export function ListRow({ title, subtitle, subtitleTone = 'muted', time, badge, leading, actionLabel, onAction, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={{ minHeight: size.listRow, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 4 }}>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <AppText variant="rowTitle" numberOfLines={1} style={{ flex: 1 }}>
            {title}
          </AppText>
          {time ? (
            <AppText variant="caption" color="mu2" style={{ marginTop: 2 }}>
              {time}
            </AppText>
          ) : null}
        </View>
        {subtitle ? (
          <AppText variant="rowPreview" numberOfLines={2} style={{ color: subtitleTone === 'amber' ? colors.amber : colors.mu }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {badge ? <Badge count={badge} /> : null}
      {actionLabel ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onAction}
          style={{ height: 36, paddingHorizontal: 14, borderRadius: radius.capsule, backgroundColor: colors.buttonLight, alignItems: 'center', justifyContent: 'center' }}>
          <AppText variant="caption" style={{ color: colors.buttonLightText, fontWeight: '600' }}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </Pressable>
  );
}
