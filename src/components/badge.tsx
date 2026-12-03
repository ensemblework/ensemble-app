import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors } from '@/theme';

type Props = {
  /** Number to show; `0` or `undefined` hides the badge. Pass `dot` for a plain dot. */
  count?: number;
  dot?: boolean;
  /** Amber is reserved for "Needs you"; orange for unread counts in Node. */
  tone?: 'amber' | 'accent';
};

export function Badge({ count, dot, tone = 'amber' }: Props) {
  const backgroundColor = tone === 'amber' ? colors.amber : colors.accent;
  if (dot) return <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor }} />;
  if (!count) return null;
  return (
    <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor, alignItems: 'center', justifyContent: 'center' }}>
      <AppText variant="meta" style={{ color: '#000', fontWeight: '700', fontVariant: ['tabular-nums'] }}>
        {count > 99 ? '99+' : count}
      </AppText>
    </View>
  );
}
