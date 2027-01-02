import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Badge } from '@/components/badge';
import { pressFeedback } from '@/components/press-feedback';
import { colors, radius, size, space } from '@/theme';
import { haptics } from '@/utils/haptics';

type Props = {
  title: string;
  subtitle?: string;
  /** Amber only when the row is something that needs you. */
  subtitleTone?: 'muted' | 'amber';
  time?: string;
  badge?: number;
  /** Amber when the count is things that need you; orange (`accent`) for unread messages in Node. */
  badgeTone?: 'amber' | 'accent';
  leading?: ReactNode;
  actionLabel?: string;
  /** Light for the main answer (Allow); dark for one that opens more (Reply, Apply). */
  actionTone?: 'light' | 'dark';
  onAction?: () => void;
  onPress?: () => void;
  /** On a raised card (Agents home's groups): pressed, it lights up one step higher than the card. */
  onCard?: boolean;
};

/**
 * Agents and Node list row: avatar, title, preview, and a time, badge or action.
 * The action button sits beside the row's own button, not inside it, so screen
 * readers reach both and the web does not nest one button in another.
 */
export function ListRow({ title, subtitle, subtitleTone = 'muted', time, badge, badgeTone = 'amber', leading, actionLabel, actionTone = 'light', onAction, onPress, onCard = false }: Props) {
  return (
    <View style={{ minHeight: size.listRow, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 4 }}>
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        disabled={!onPress}
        onPress={
          onPress
            ? () => {
                haptics.tap();
                onPress();
              }
            : undefined
        }
        // Pressed, the row lights up a little past its text and gives a little, as an Agents thread row and a Chats row do.
        style={({ pressed }) => ({
          flex: 1,
          alignSelf: 'stretch',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          marginLeft: -space.sm,
          paddingLeft: space.sm,
          paddingRight: space.xs,
          borderRadius: radius.md,
          borderCurve: 'continuous',
          backgroundColor: pressed ? (onCard ? colors.s2 : colors.s1) : 'transparent',
          transform: [{ scale: pressed ? 0.985 : 1 }],
        })}>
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
        {badge ? <Badge count={badge} tone={badgeTone} /> : null}
      </Pressable>
      {actionLabel ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={() => {
            haptics.tap();
            onAction?.();
          }}
          style={(state) => [{ height: 36, paddingHorizontal: 14, borderRadius: radius.capsule, backgroundColor: actionTone === 'light' ? colors.buttonLight : colors.s2, alignItems: 'center', justifyContent: 'center' }, pressFeedback(state)]}>
          <AppText variant="caption" style={{ color: actionTone === 'light' ? colors.buttonLightText : colors.tx, fontWeight: '600' }}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
