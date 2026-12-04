import { Link, router, Stack, type Href } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useDocuments } from '@/api/hub/documents';
import { isoWeek, useWeeklyRecap } from '@/api/hub/recap';
import { useRoutines } from '@/api/hub/routines';
import { useRuns } from '@/api/hub/runs';
import { useShell } from '@/api/hub/shell';
import { clockTime, routineRow, runRow, runsSummary } from '@/api/hub/runs-view';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { Icon, type IconName } from '@/components/icon';
import { colors, radius, space } from '@/theme';

import { Card, ScreenTitle, SectionLabel } from './ui';

/**
 * More tab, from design/06-more/01-more.png: Runs, Routines, Metrics, Files,
 * and Weekly recap under Optional. Settings is not listed here (it opens from
 * the account sheet). Each subtitle is live when its data has loaded.
 */
export function MoreScreen() {
  const shell = useShell();
  const runs = useRuns();
  const routines = useRoutines();
  const files = useDocuments();
  const recap = useWeeklyRecap();
  const initial = shell.data?.user.name.trim().charAt(0).toUpperCase() || 'A';

  const runsLine = useMemo(() => {
    if (!runs.data) return 'Agent runs';
    const rows = runs.data.pages.flatMap((page) => page.runs.map((run) => runRow(run)));
    const routineRows = (routines.data?.routines ?? []).map(routineRow).filter((row) => row !== null);
    return runsSummary([...rows, ...routineRows]);
  }, [runs.data, routines.data]);

  const routinesLine = useMemo(() => {
    const list = routines.data?.routines;
    if (!list) return 'Instructions on a schedule';
    const next = list
      .map((r) => r.nextRunAt)
      .filter((at): at is string => Boolean(at))
      .sort()[0];
    const count = `${list.length} ${list.length === 1 ? 'routine' : 'routines'}`;
    return next ? `${count} · next ${clockTime(next)}` : count;
  }, [routines.data]);

  const filesLine = files.data ? `${files.data.length} ${files.data.length === 1 ? 'file' : 'files'} · view only for code` : 'Documents, and code to read';
  const recapLine = recap.data ? `Week ${isoWeek(recap.data.start)} is ready` : 'This week';

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Link href="/account" asChild>
              <Pressable accessibilityLabel="Account" accessibilityRole="button">
                <Avatar kind="person" initial={initial} size={40} />
              </Pressable>
            </Link>
          ),
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 120 }}>
        <ScreenTitle title="More" />
        <View style={{ paddingHorizontal: space.screen, paddingTop: space.xl }}>
          <Card style={{ overflow: 'hidden' }}>
            <MoreRow href="/more/runs" icon="run" title="Runs" subtitle={runsLine} />
            <MoreRow href="/more/routines" icon="clock" title="Routines" subtitle={routinesLine} divider />
            <MoreRow href="/more/metrics" icon="metrics" title="Metrics" subtitle="Agent limits and usage" divider />
            <MoreRow href="/more/files" icon="files" title="Files" subtitle={filesLine} divider />
          </Card>
          <SectionLabel title="Optional" />
          <Card style={{ overflow: 'hidden' }}>
            <MoreRow href="/more/recap" icon="recap" title="Weekly recap" subtitle={recapLine} />
          </Card>
        </View>
      </ScrollView>
    </>
  );
}

/** One More row (`.crow`): icon box, title, subtitle, chevron. */
function MoreRow({ href, icon, title, subtitle, divider }: { href: Href; icon: IconName; title: string; subtitle: string; divider?: boolean }) {
  return (
    <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${subtitle}`}
        onPress={() => router.push(href)}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          paddingHorizontal: space.lg,
          paddingVertical: 14,
          borderTopWidth: divider ? 1 : 0,
          borderTopColor: colors.line,
          backgroundColor: pressed ? colors.s2 : 'transparent',
        })}>
        <View style={{ width: 36, height: 36, borderRadius: radius.sm, borderCurve: 'continuous', backgroundColor: colors.s2, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={19} color={colors.tx2} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="listTitle" style={{ color: colors.tx }} numberOfLines={1}>
            {title}
          </AppText>
          <AppText variant="meta" style={{ color: colors.mu }} numberOfLines={1}>
            {subtitle}
          </AppText>
        </View>
        <Icon name="chevronRight" size={16} color={colors.mu2} />
    </Pressable>
  );
}
