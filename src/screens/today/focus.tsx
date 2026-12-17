import { Pressable, View } from 'react-native';

import type { TodayView } from '@/api/hub/today-view';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { focusTags, focusTone, type FocusTag } from './focus-model';
import { TONES } from './tones';

/**
 * Focus now: the next few tasks in order. Each row has its place in a ring (red when overdue,
 * blue when due today), the title, and its due day and priority as small tags.
 */
export function FocusCard({ focus, onOpen }: { focus: TodayView['focus']; onOpen: (id: string) => void }) {
  return (
    <View style={styles.card}>
      {focus.length > 0 ? (
        focus.map((item, index) => {
          const tags = focusTags(item.meta);
          const ring = TONES[focusTone(tags)];
          const pressing = focusTone(tags) !== 'neutral';
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={item.meta ? `${index + 1}. ${item.title}, ${item.meta}` : `${index + 1}. ${item.title}`}
              accessibilityHint="Opens the task's page"
              onPress={() => {
                haptics.tap();
                onOpen(item.id);
              }}
              style={({ pressed }) => [styles.row, index > 0 ? styles.rowLine : null, pressed ? { backgroundColor: colors.s2 } : null]}>
              <View style={[styles.ring, { borderColor: pressing ? ring.color : colors.s3, backgroundColor: pressing ? ring.wash : 'transparent' }]}>
                <AppText variant="figure" style={{ color: pressing ? ring.color : colors.mu, fontSize: 12.5 }}>
                  {index + 1}
                </AppText>
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <AppText variant="cardTitle" numberOfLines={2}>
                  {item.title}
                </AppText>
                {tags.length > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {tags.map((tag) => (
                      <TagPill key={tag.label} tag={tag} />
                    ))}
                  </View>
                ) : null}
              </View>
              <View style={{ alignSelf: 'center' }}>
                <Icon name="chevronRight" size={15} color={colors.mu2} />
              </View>
            </Pressable>
          );
        })
      ) : (
        <View style={[styles.row, { alignItems: 'center' }]}>
          <View style={[styles.ring, { borderWidth: 0, backgroundColor: TONES.green.wash }]}>
            <Icon name="check" size={14} color={TONES.green.color} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="cardTitle">Nothing in focus</AppText>
            <AppText variant="caption">Tasks due soon on your board show here.</AppText>
          </View>
        </View>
      )}
    </View>
  );
}

function TagPill({ tag }: { tag: FocusTag }) {
  const tone = TONES[tag.tone];
  return (
    <View style={[styles.pill, { backgroundColor: tone.wash }]}>
      {tag.icon ? <Icon name={tag.icon} size={11} color={tone.color} /> : null}
      <AppText variant="badge" style={{ color: tag.tone === 'neutral' ? colors.tx2 : tone.color, fontSize: 11.5 }}>
        {tag.label}
      </AppText>
    </View>
  );
}

const styles = {
  card: {
    marginHorizontal: space.screen,
    marginTop: space.md,
    borderRadius: radius.xl,
    borderCurve: 'continuous',
    backgroundColor: colors.s1,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: 14, paddingHorizontal: space.lg },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  ring: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginTop: -1 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 22, paddingHorizontal: 8, borderRadius: radius.tag, borderCurve: 'continuous' },
} as const;
