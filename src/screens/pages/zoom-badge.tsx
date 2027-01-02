import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { GlassSurface } from '@/components/glass-surface';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * How far a drawing surface is zoomed (GoodNotes' "100%"), shown only while it is not 100%: one tap goes back to
 * 100%. It floats at the top left, under the header and clear of the pen bar's usual places, so it moves nothing.
 */
export function ZoomBadge({ zoom, onReset, top, left }: { zoom: number; onReset: () => void; top: number; left: number }) {
  if (Math.abs(zoom - 1) < 0.01) return null;
  const percent = `${Math.round(zoom * 100)}%`;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top, left }}>
      <GlassSurface interactive style={{ borderRadius: radius.capsule }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Zoomed to ${percent}`}
          accessibilityHint="Back to 100%"
          onPress={() => {
            haptics.tap();
            onReset();
          }}
          style={({ pressed }) => ({ height: 36, paddingHorizontal: space.md, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <AppText variant="chipTitle" style={{ color: colors.tx, fontVariant: ['tabular-nums'] }}>
            {percent}
          </AppText>
        </Pressable>
      </GlassSurface>
    </View>
  );
}
