import { router, type Href } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useDocuments } from '@/api/hub/documents';
import { isoWeek, useWeeklyRecap } from '@/api/hub/recap';
import { useRoutines } from '@/api/hub/routines';
import { useRuns } from '@/api/hub/runs';
import { clockTime, routineRow, runRow, runsSummary } from '@/api/hub/runs-view';
import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { openInTab, TabRootHeader, useInSidebar, useIsOpenBeside, useOpenDetail } from '@/components/split-view';
import { useWhiteboardsOn } from '@/api/hub/whiteboards';
import { useDeviceDrawingToolsOn } from '@/stores/drawing-tools';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { Card, ScreenTitle, SectionLabel } from './ui';

/**
 * More tab, from design/06-more/01-more.png: Runs, Routines, Metrics, Files,
 * and Weekly recap under Optional. Settings is not listed here (it opens from
 * the account sheet). Each subtitle is live when its data has loaded.
 */
export function MoreScreen() {
  const runs = useRuns();
  const routines = useRoutines();
  const files = useDocuments();
  const recap = useWeeklyRecap();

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
  const whiteboardsOn = useWhiteboardsOn();
  const drawingTools = useDeviceDrawingToolsOn();
  const whiteboardsShelved = whiteboardsOn && !drawingTools;
  const recapLine = recap.data ? `Week ${isoWeek(recap.data.start)} is ready` : 'This week';

  return (
    <>
      <TabRootHeader />
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 120 }}>
        <ScreenTitle title="More" />
        <View style={{ paddingHorizontal: space.screen, paddingTop: space.xl }}>
          <Card style={{ overflow: 'hidden' }}>
            <MoreRow href="/more/runs" icon="run" title="Runs" subtitle={runsLine} />
            <MoreRow href="/more/routines" icon="routine" title="Routines" subtitle={routinesLine} divider />
            <MoreRow href="/more/metrics" icon="metrics" title="Metrics" subtitle="Agent limits and usage" divider />
            <MoreRow href="/more/files" icon="files" title="Files" subtitle={filesLine} divider />
          </Card>
          <SectionLabel title="Optional" />
          <Card style={{ overflow: 'hidden' }}>
            <MoreRow href="/more/recap" icon="recap" title="Weekly recap" subtitle={recapLine} />
            {/* With drawing tools hidden on this device the Whiteboards view leaves Pages (the web keeps the Whiteboard
                out of its main row then, in All tools): the boards stay a row away, in the Pages tab. */}
            {whiteboardsShelved ? <MoreRow href={WHITEBOARDS} icon="draw" title="Whiteboards" subtitle="Drawing tools are hidden on this device" divider elsewhere /> : null}
          </Card>
        </View>
      </ScrollView>
    </>
  );
}

/** One More row (`.crow`): icon box, title, subtitle, chevron. */
const WHITEBOARDS: Href = '/pages/whiteboards';

/** `elsewhere`: the row opens a screen of another tab (in that tab, as Today's links do), never beside this list. */
function MoreRow({ href, icon, title, subtitle, divider, elsewhere }: { href: Href; icon: IconName; title: string; subtitle: string; divider?: boolean; elsewhere?: boolean }) {
  // On an iPad the list sits beside what it opens, as in iPad Settings: the open row is marked and has no chevron.
  const open = useOpenDetail();
  const inSidebar = useInSidebar();
  const selected = useIsOpenBeside(href);
  return (
    <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${subtitle}`}
        accessibilityState={{ selected }}
        onPress={() => {
          haptics.tap();
          if (elsewhere) openInTab(href, () => router.push(href));
          else open(href);
        }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          paddingHorizontal: space.lg,
          paddingVertical: 14,
          borderTopWidth: divider ? 1 : 0,
          borderTopColor: colors.line,
          backgroundColor: selected ? colors.s3 : pressed ? colors.s2 : 'transparent',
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
        {inSidebar && !elsewhere ? null : <Icon name="chevronRight" size={16} color={colors.mu2} />}
    </Pressable>
  );
}
