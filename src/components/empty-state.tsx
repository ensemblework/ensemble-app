import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { withHaptic } from '@/components/haptic-press';
import { pressFeedback } from '@/components/press-feedback';
import { colors, radius } from '@/theme';

type Props = {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
};

/** Nothing to show. The mark is a line icon, never an emoji. */
export function EmptyState({ title, body, actionLabel, onAction }: Props) {
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: 40, gap: 10 }}>
      <View
        style={{
          width: 96,
          height: 96,
          borderRadius: 48,
          borderWidth: 2,
          borderColor: colors.greenLine,
          backgroundColor: colors.greenSoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 16,
        }}>
        <Icon name="check" size={44} color={colors.green} />
      </View>
      <AppText variant="emptyTitle" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      <AppText variant="nodeBubble" style={{ color: colors.mu, textAlign: 'center' }}>
        {body}
      </AppText>
      {actionLabel ? (
        <Pressable
          accessibilityRole="button"
          onPress={withHaptic(onAction)}
          style={(state) => [
            {
              marginTop: 12,
              height: 44,
              paddingHorizontal: 18,
              borderRadius: radius.capsule,
              backgroundColor: colors.buttonLight,
              alignItems: 'center',
              justifyContent: 'center',
            },
            pressFeedback(state),
          ]}>
          <AppText variant="callout" style={{ color: colors.buttonLightText, fontWeight: '600' }}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
