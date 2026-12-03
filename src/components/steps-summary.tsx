import { ActivityIndicator, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius } from '@/theme';

type Props = {
  count: number;
  detail: string;
  /** The step still running. Omitted once the run has finished. */
  current?: string;
};

/** "6 steps" with the files read, and the line that is still running. */
export function StepsSummary({ count, detail, current }: Props) {
  const noun = count === 1 ? 'step' : 'steps';
  return (
    <View
      style={{
        backgroundColor: colors.stepsBg,
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: colors.line,
        paddingHorizontal: 14,
        borderCurve: 'continuous',
      }}>
      <View style={{ height: 46, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="lines" size={17} color={colors.mu} />
        <AppText variant="rowPreview" style={{ color: colors.tx2 }}>{`${count} ${noun}`}</AppText>
        <AppText variant="caption" numberOfLines={1} style={{ flex: 1 }}>
          {detail}
        </AppText>
        <Icon name="chevronDown" size={15} color={colors.mu} />
      </View>
      {current ? (
        <View style={{ height: 40, borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ActivityIndicator color={colors.blue} size="small" />
          <AppText variant="caption" numberOfLines={1} style={{ flex: 1, color: colors.tx2 }}>
            {current}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}
