import { Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Share, View } from 'react-native';

import { isoWeek, recapTiles, useWeeklyRecap, type RecapLink } from '@/api/hub/recap';
import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { colors, radius, space } from '@/theme';

import { Card, ScreenTitle, SectionLabel, StateBlock } from './ui';
import { openWeb } from './web';

/**
 * Weekly recap (optional in v1), from design/06-more/06-weekly-recap.png:
 * the week in a sentence, three counts, what got done, and what is due next
 * week. Share sends the recap's Markdown through the system share sheet.
 */
export function RecapScreen() {
  const recap = useWeeklyRecap();
  const [pulling, setPulling] = useState(false);
  const data = recap.data;

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () =>
            data ? (
              <GlassButton
                icon="share"
                label="Share recap"
                onPress={() => void Share.share({ title: `Week ${isoWeek(data.start)}`, message: data.markdown || data.narrative }).catch(() => undefined)}
              />
            ) : null,
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ paddingBottom: 60 }}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            onRefresh={() => {
              setPulling(true);
              void recap.refetch().finally(() => setPulling(false));
            }}
            tintColor={colors.tx2}
          />
        }>
        {recap.isPending ? (
          <View style={{ paddingHorizontal: space.screen, gap: space.md }}>
            <LoadingSkeleton height={34} width="45%" />
            <LoadingSkeleton height={110} radius={radius.xl} />
            <LoadingSkeleton height={84} radius={radius.pin} />
          </View>
        ) : recap.isError || !data ? (
          <StateBlock>
            <ErrorState title="Couldn't load the recap" onRetry={() => void recap.refetch()} />
          </StateBlock>
        ) : (
          <>
            <ScreenTitle title={`Week ${isoWeek(data.start)}`} subtitle={`Weekly recap · ${data.label}`} />
            <View style={{ paddingHorizontal: space.screen, paddingTop: space.xl }}>
              <Card style={{ padding: space.lg }}>
                <AppText variant="nodeBubble" style={{ color: colors.tx }} selectable>
                  {data.narrative || 'A quiet week.'}
                </AppText>
              </Card>

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                {recapTiles(data).map((tile) => (
                  <View
                    key={tile.label}
                    accessible
                    accessibilityLabel={`${tile.value} ${tile.label}`}
                    style={{ flex: 1, minWidth: 0, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line, borderRadius: radius.pin, borderCurve: 'continuous', padding: 14 }}>
                    <AppText variant="title" style={{ color: colors.tx }} numberOfLines={1} adjustsFontSizeToFit>
                      {tile.value}
                    </AppText>
                    <AppText variant="label" style={{ color: colors.mu, marginTop: 2 }} numberOfLines={1}>
                      {tile.label}
                    </AppText>
                  </View>
                ))}
              </View>

              <SectionLabel title="Done" />
              {data.done.length === 0 ? (
                <AppText variant="callout" style={{ color: colors.mu }}>
                  Nothing finished yet this week.
                </AppText>
              ) : (
                data.done.map((item, index) => <DoneRow key={`${item.title}-${index}`} item={item} />)
              )}

              <SectionLabel title="Next week" />
              <Card style={{ paddingHorizontal: space.lg, paddingVertical: space.md }}>
                <AppText variant="cardBody" style={{ color: data.ahead.dueNextWeek.length ? colors.tx2 : colors.mu }}>
                  {data.ahead.dueNextWeek.length ? data.ahead.dueNextWeek.map((item) => item.title).join(' · ') : 'Nothing due next week.'}
                </AppText>
              </Card>
            </View>
          </>
        )}
      </ScrollView>
    </>
  );
}

function DoneRow({ item }: { item: RecapLink }) {
  const href = item.href?.startsWith('/') ? item.href : null;
  const body = (
    <>
      <View style={{ width: 8, height: 8, borderRadius: radius.capsule, backgroundColor: colors.purple }} />
      <View style={{ flex: 1, gap: 3 }}>
        <AppText variant="itemTitle" style={{ color: colors.tx }} numberOfLines={1}>
          {item.title}
        </AppText>
        {item.detail ? (
          <AppText variant="meta" style={{ color: colors.mu }} numberOfLines={1}>
            {item.detail}
          </AppText>
        ) : null}
      </View>
    </>
  );
  const style = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: space.md, minHeight: 54, paddingVertical: space.sm, paddingHorizontal: 2 };
  if (!href) return <View style={style}>{body}</View>;
  return (
    <Pressable accessibilityRole="link" accessibilityHint="Opens on the web" onPress={() => openWeb(href)} style={({ pressed }) => [style, { opacity: pressed ? 0.7 : 1 }]}>
      {body}
    </Pressable>
  );
}
