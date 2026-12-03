import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { GlassSurface } from '@/components/glass-surface';
import { colors, radius, size } from '@/theme';

/** The day marker between messages. */
export function DatePill({ label }: { label: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <GlassSurface
        fill="glass"
        style={{ height: size.datePill, borderRadius: radius.pill, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' }}>
        <AppText variant="caption" style={{ color: colors.tx2 }}>
          {label}
        </AppText>
      </GlassSurface>
    </View>
  );
}
