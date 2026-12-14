import { ActivityIndicator, Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import type { TraceLabel } from '@/components/trace-model';
import { colors } from '@/theme';
import { haptics } from '@/utils/haptics';

type Props = {
  label: TraceLabel;
  /** Opens the trace sheet. Without it the row is text (a run with nothing to show). */
  onPress?: () => void;
  /** Extra words for screen readers ("34 tool calls"). */
  hint?: string;
};

/**
 * One short row for a run of thinking and tool calls, as the Claude iPhone
 * app draws it: a line icon (a spinner while it runs), muted words and a
 * chevron. Tapping it opens the run in the trace sheet.
 */
export function TraceRow({ label, onPress, hint }: Props) {
  const failed = label.failed ? `${label.failed} failed` : null;
  const spoken = [label.text, hint, failed].filter(Boolean).join(', ');
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={spoken}
      accessibilityHint={onPress ? 'Shows each step' : undefined}
      disabled={!onPress}
      onPress={
        onPress
          ? () => {
              haptics.tap();
              onPress();
            }
          : undefined
      }
      hitSlop={6}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34, alignSelf: 'flex-start', maxWidth: '100%', opacity: pressed ? 0.55 : 1 })}>
      <View style={{ width: 18, alignItems: 'center' }}>
        {label.running ? (
          <ActivityIndicator size="small" color={colors.mu} />
        ) : label.icon === 'dot' ? (
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.mu }} />
        ) : (
          <Icon name={label.icon} size={15} color={colors.mu} />
        )}
      </View>
      <AppText variant="stepRow" numberOfLines={1} style={{ flexShrink: 1 }}>
        {label.text}
      </AppText>
      {failed ? (
        <AppText variant="stepRow" numberOfLines={1} style={{ color: colors.red, flexShrink: 0 }}>
          {`· ${failed}`}
        </AppText>
      ) : null}
      {onPress ? <Icon name="chevronRight" size={12} color={colors.mu} /> : null}
    </Pressable>
  );
}
