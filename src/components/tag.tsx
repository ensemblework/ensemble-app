import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, radius } from '@/theme';

const TONES = {
  purple: { backgroundColor: colors.tagPurpleBg, color: colors.tagPurpleFg },
  blue: { backgroundColor: colors.tagBlueBg, color: colors.tagBlueFg },
  green: { backgroundColor: colors.tagGreenBg, color: colors.tagGreenFg },
} as const;

export type TagTone = keyof typeof TONES;

/** The single label on a board card or a property. No amber: amber is only for "Needs you". */
export function Tag({ label, tone = 'purple' }: { label: string; tone?: TagTone }) {
  const toneStyle = TONES[tone];
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: toneStyle.backgroundColor,
        borderRadius: radius.tag,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderCurve: 'continuous',
      }}>
      <AppText variant="tag" style={{ color: toneStyle.color }}>
        {label}
      </AppText>
    </View>
  );
}
