import { Pressable, ScrollView, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import type { SuggestionRow } from './page-suggestions';

type Props = {
  title: string;
  rows: readonly SuggestionRow[];
  /** Shown instead of rows while they load, or when nothing matches. */
  status?: string | null;
  onPick: (row: SuggestionRow) => void;
  onClose: () => void;
  /** Inside a sheet that has its own title and close: no header of its own. */
  bare?: boolean;
};

const ROW = 52;
/** About four and a half rows, so it is clear the list scrolls. */
const MAX_HEIGHT = ROW * 4.5;

/**
 * The `@` and `/` lists, and the + panel: a native list docked on the keyboard toolbar, above the
 * keyboard, so it never covers the line being typed (the page scrolls that line above it).
 * Picking keeps the keyboard up.
 */
export function SuggestionList({ title, rows, status, onPick, onClose, bare = false }: Props) {
  return (
    <View
      accessibilityRole="menu"
      accessibilityLabel={title}
      style={{
        marginHorizontal: space.sm,
        marginBottom: space.sm,
        borderRadius: radius.lg,
        borderCurve: 'continuous',
        backgroundColor: colors.s2,
        borderWidth: 1,
        borderColor: colors.glassLine,
        overflow: 'hidden',
      }}>
      {bare ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: space.lg, paddingRight: space.xs, height: 36, borderBottomWidth: 1, borderBottomColor: colors.line }}>
          <AppText variant="label" style={{ flex: 1 }}>
            {title}
          </AppText>
          <Pressable accessibilityRole="button" accessibilityLabel={`Close ${title.toLowerCase()}`} hitSlop={6} onPress={onClose} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={14} color={colors.mu} />
          </Pressable>
        </View>
      )}
      {status ? (
        <AppText variant="note" accessibilityLiveRegion="polite" style={{ paddingHorizontal: space.lg, paddingVertical: space.md }}>
          {status}
        </AppText>
      ) : (
        <ScrollView keyboardShouldPersistTaps="always" bounces={false} style={{ maxHeight: MAX_HEIGHT }}>
          {rows.map((row, index) => (
            <Pressable
              key={row.key}
              accessibilityRole="menuitem"
              accessibilityLabel={[row.title, row.badge, row.detail].filter(Boolean).join(', ')}
              disabled={!row.choice}
              onPress={() => {
                haptics.select();
                onPick(row);
              }}
              style={({ pressed }) => ({
                minHeight: ROW,
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.md,
                paddingHorizontal: space.md,
                paddingVertical: 6,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: colors.line,
                backgroundColor: pressed ? colors.s3 : 'transparent',
              })}>
              <View style={{ width: 32, height: 32, borderRadius: radius.sm, borderCurve: 'continuous', backgroundColor: colors.s3, alignItems: 'center', justifyContent: 'center' }}>
                {row.glyph ? (
                  <AppText variant="buttonSmall" style={{ color: colors.tx2 }}>
                    {row.glyph}
                  </AppText>
                ) : (
                  <Icon name={row.icon ?? 'document'} size={16} color={colors.tx2} />
                )}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="listLabel" numberOfLines={1} style={!row.choice ? { color: colors.mu } : null}>
                  {row.title}
                </AppText>
                {row.detail ? (
                  <AppText variant="caption" numberOfLines={1}>
                    {row.detail}
                  </AppText>
                ) : null}
              </View>
              {row.badge ? (
                <AppText variant="time" numberOfLines={1}>
                  {row.badge}
                </AppText>
              ) : null}
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
