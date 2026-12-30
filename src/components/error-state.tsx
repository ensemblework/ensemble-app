import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { withHaptic } from '@/components/haptic-press';
import { pressFeedback } from '@/components/press-feedback';
import { colors, radius } from '@/theme';

type Props = {
  title?: string;
  body?: string;
  onRetry?: () => void;
};

/** A load failed. Retry stays on the screen that asked for the data. */
export function ErrorState({ title = "Couldn't load this", body = 'Check the connection and try again.', onRetry }: Props) {
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: 40, gap: 10 }}>
      <View
        style={{
          width: 96,
          height: 96,
          borderRadius: 48,
          borderWidth: 2,
          borderColor: colors.redLine,
          backgroundColor: colors.redSoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 16,
        }}>
        <Icon name="alert" size={40} color={colors.red} />
      </View>
      <AppText variant="emptyTitle" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      <AppText variant="nodeBubble" style={{ color: colors.mu, textAlign: 'center' }}>
        {body}
      </AppText>
      {onRetry ? (
        <Pressable
          accessibilityRole="button"
          onPress={withHaptic(onRetry)}
          style={(state) => [
            {
              marginTop: 12,
              height: 44,
              paddingHorizontal: 18,
              borderRadius: radius.capsule,
              backgroundColor: colors.s2,
              alignItems: 'center',
              justifyContent: 'center',
            },
            pressFeedback(state),
          ]}>
          <AppText variant="callout" style={{ fontWeight: '600' }}>
            Try again
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
