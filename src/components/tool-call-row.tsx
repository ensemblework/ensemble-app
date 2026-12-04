import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius } from '@/theme';

/** One tool the agent called, collapsed to a single line. */
export function ToolCallRow({ title, detail }: { title: string; detail?: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: colors.toolRow,
        borderRadius: radius.sm,
        paddingVertical: 7,
        paddingHorizontal: 11,
        borderCurve: 'continuous',
      }}>
      <Icon name="paperclip" size={13} color={colors.mu} />
      <AppText variant="caption" style={{ color: colors.tx2, fontWeight: '600' }}>
        {title}
      </AppText>
      {detail ? (
        <AppText variant="caption" numberOfLines={1} style={{ flex: 1 }}>
          {detail}
        </AppText>
      ) : null}
    </View>
  );
}

/** The collapsed "Used N tools" line above a thread bubble. */
export function UsedTools({ count, summary }: { count: number; summary?: string }) {
  const noun = count === 1 ? 'tool' : 'tools';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <AppText variant="caption">
        Used <AppText variant="caption" style={{ color: colors.tx2, fontWeight: '600' }}>{`${count} ${noun}`}</AppText>
      </AppText>
      {summary ? (
        <AppText variant="caption" numberOfLines={1} style={{ flex: 1 }}>
          {summary}
        </AppText>
      ) : null}
    </View>
  );
}
