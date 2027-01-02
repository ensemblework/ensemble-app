import { router, type Href } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { useDocuments } from '@/api/hub/documents';
import { isoWeek, useWeeklyRecap } from '@/api/hub/recap';
import { useRoutines } from '@/api/hub/routines';
import { useRuns } from '@/api/hub/runs';
import { clockTime, routineRow, runRow, runsSummary, type RunRow } from '@/api/hub/runs-view';
import { useWhiteboardsOn } from '@/api/hub/whiteboards';
import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { usePullRefresh } from '@/components/pull-refresh';
import { openInTab, TabRootHeader, useInSidebar, useIsOpenBeside, useOpenDetail } from '@/components/split-view';
import { TONES, type Tone } from '@/screens/today/tones';
import { useDeviceDrawingToolsOn } from '@/stores/drawing-tools';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { FoldBody, FoldHeader } from './fold-section';
import { useFold } from './fold-store';
import { moreGlance, runsTag, type RowTag } from './more-model';
import { Card, ScreenTitle } from './ui';

const RUNS: Href = '/more/runs';
const ROUTINES: Href = '/more/routines';
const WHITEBOARDS: Href = '/pages/whiteboards';
const NOT_LOADED = "Couldn't load. Pull down to try again.";

/**
 * More tab, from design/06-more/01-more.png: Runs, Routines, Metrics, Files,
 * and Weekly recap under Optional. Settings is not listed here (it opens from
 * the account sheet). Each subtitle is live when its data has loaded.
 *
 * On top of the mockup, in Today's soft colours: a glance (runs today, running,
 * routines on), a tinted icon on each row, a tag on Runs for what needs a look
 * first, and sections that fold (Activity, Library, Optional), kept as they were
 * left on this device. Pull down to refresh everything.
 */
export function MoreScreen() {
  const runs = useRuns();
  const routines = useRoutines();
  const files = useDocuments();
  const recap = useWeeklyRecap();
  const pull = usePullRefresh(() => Promise.allSettled([runs.refetch(), routines.refetch(), files.refetch(), recap.refetch()]));

  const rows = useMemo<RunRow[] | null>(() => {
    if (!runs.data) return null;
    const runRows = runs.data.pages.flatMap((page) => page.runs.map((run) => runRow(run)));
    const routineRows = (routines.data?.routines ?? []).map(routineRow).filter((row): row is RunRow => row !== null);
    return [...runRows, ...routineRows];
  }, [runs.data, routines.data]);

  const glance = useMemo(() => (rows ? moreGlance(rows, routines.data?.routines ?? []) : null), [rows, routines.data]);

  const runsLine = rows ? runsSummary(rows) : runs.isError ? NOT_LOADED : 'Agent runs';

  const routinesLine = useMemo(() => {
    const list = routines.data?.routines;
    if (!list) return routines.isError ? NOT_LOADED : 'Instructions on a schedule';
    const next = list
      .map((r) => r.nextRunAt)
      .filter((at): at is string => Boolean(at))
      .sort()[0];
    const count = `${list.length} ${list.length === 1 ? 'routine' : 'routines'}`;
    return next ? `${count} · next ${clockTime(next)}` : count;
  }, [routines.data, routines.isError]);

  const filesCount = files.data ? `${files.data.length} ${files.data.length === 1 ? 'file' : 'files'}` : null;
  const filesLine = filesCount ? `${filesCount} · view only for code` : files.isError ? NOT_LOADED : 'Documents, and code to read';
  const whiteboardsOn = useWhiteboardsOn();
  const drawingTools = useDeviceDrawingToolsOn();
  const whiteboardsShelved = whiteboardsOn && !drawingTools;
  const recapLine = recap.data ? `Week ${isoWeek(recap.data.start)} is ready` : 'This week';

  const [activityOpen, toggleActivity] = useFold('more.activity');
  const [libraryOpen, toggleLibrary] = useFold('more.library');
  const [optionalOpen, toggleOptional] = useFold('more.optional');

  return (
    <>
      <TabRootHeader />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ paddingBottom: 120 }}
        refreshControl={<RefreshControl {...pull} />}>
        <ScreenTitle title="More" />
        <View style={{ paddingHorizontal: space.screen, paddingTop: space.xl }}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <GlanceTile value={glance?.today} label="Runs today" tone="green" href={RUNS} />
            <GlanceTile value={glance?.running} label="Running" tone="blue" live={(glance?.running ?? 0) > 0} href={RUNS} />
            <GlanceTile value={routines.data ? glance?.routinesOn : undefined} label="Routines on" tone="purple" href={ROUTINES} />
          </View>

          <FoldHeader title="Activity" icon="clock" tone="blue" open={activityOpen} onToggle={toggleActivity} summary={runsLine} />
          <FoldBody open={activityOpen}>
            <Card style={{ overflow: 'hidden' }}>
              <MoreRow href={RUNS} icon="run" tone="blue" title="Runs" subtitle={runsLine} tag={glance ? runsTag(glance) : null} />
              <MoreRow href={ROUTINES} icon="routine" tone="purple" title="Routines" subtitle={routinesLine} divider />
              <MoreRow href="/more/metrics" icon="metrics" tone="green" title="Metrics" subtitle="Agent limits and usage" divider />
            </Card>
          </FoldBody>

          <FoldHeader title="Library" icon="folder" tone="green" open={libraryOpen} onToggle={toggleLibrary} note={filesCount ?? undefined} summary={filesLine} />
          <FoldBody open={libraryOpen}>
            <Card style={{ overflow: 'hidden' }}>
              <MoreRow href="/more/files" icon="files" tone="blue" title="Files" subtitle={filesLine} />
            </Card>
          </FoldBody>

          <FoldHeader title="Optional" icon="recap" tone="purple" open={optionalOpen} onToggle={toggleOptional} summary={recapLine} />
          <FoldBody open={optionalOpen}>
            <Card style={{ overflow: 'hidden' }}>
              <MoreRow href="/more/recap" icon="recap" tone="purple" title="Weekly recap" subtitle={recapLine} />
              {/* With drawing tools hidden on this device the Whiteboards view leaves Pages (the web keeps the Whiteboard
                  out of its main row then, in All tools): the boards stay a row away, in the Pages tab. */}
              {whiteboardsShelved ? <MoreRow href={WHITEBOARDS} icon="draw" tone="green" title="Whiteboards" subtitle="Drawing tools are hidden on this device" divider elsewhere /> : null}
            </Card>
          </FoldBody>
        </View>
      </ScrollView>
    </>
  );
}

/** One number at the top of More, with a soft dot and its label. A tap opens the list it counts. */
function GlanceTile({ value, label, tone, href, live }: { value: number | undefined; label: string; tone: Tone; href: Href; live?: boolean }) {
  const open = useOpenDetail();
  const accent = TONES[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value === undefined ? `${label}, loading` : `${value} ${label.toLowerCase()}`}
      onPress={() => {
        haptics.tap();
        open(href);
      }}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 64,
        paddingVertical: 10,
        paddingHorizontal: space.md,
        borderRadius: radius.lg,
        borderCurve: 'continuous',
        borderWidth: 1,
        borderColor: live ? `${accent.color}55` : colors.line,
        backgroundColor: live ? accent.wash : pressed ? colors.s2 : colors.s1,
        gap: 2,
      })}>
      <AppText variant="title" style={{ color: value ? colors.tx : colors.mu, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
        {value === undefined ? '–' : value}
      </AppText>
      {/* A label may take a second line: three tiles share a 320 pt iPad column or an iPhone SE, and large text. */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 5 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 5, backgroundColor: value ? accent.color : colors.mu2 }} />
        <AppText variant="caption" numberOfLines={2} style={{ flexShrink: 1 }}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const TAG_TONE: Record<RowTag['tone'], { color: string; wash: string }> = {
  blue: TONES.blue,
  red: TONES.red,
  // Amber is "Needs you" only, and a run waiting on the person is exactly that.
  amber: { color: colors.amber, wash: colors.amberSoft },
};

/**
 * One More row (`.crow`): a tinted icon well, title, subtitle, an optional tag,
 * chevron. `elsewhere`: the row opens a screen of another tab (in that tab, as
 * Today's links do), never beside this list.
 */
function MoreRow({
  href,
  icon,
  tone,
  title,
  subtitle,
  tag,
  divider,
  elsewhere,
}: {
  href: Href;
  icon: IconName;
  tone: Tone;
  title: string;
  subtitle: string;
  tag?: RowTag | null;
  divider?: boolean;
  elsewhere?: boolean;
}) {
  // On an iPad the list sits beside what it opens, as in iPad Settings: the open row is marked and has no chevron.
  const open = useOpenDetail();
  const inSidebar = useInSidebar();
  const selected = useIsOpenBeside(href);
  const accent = TONES[tone];
  const tagTone = tag ? TAG_TONE[tag.tone] : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, tag?.label].filter(Boolean).join(', ')}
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
      <View style={{ width: 36, height: 36, borderRadius: radius.sm, borderCurve: 'continuous', backgroundColor: accent.wash, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={19} color={accent.color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="listTitle" style={{ color: colors.tx }} numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="meta" style={{ color: colors.mu }} numberOfLines={1}>
          {subtitle}
        </AppText>
      </View>
      {tag && tagTone ? (
        <View style={{ paddingHorizontal: 8, height: 22, borderRadius: radius.tag, backgroundColor: tagTone.wash, justifyContent: 'center' }}>
          <AppText variant="badge" style={{ color: tagTone.color }} numberOfLines={1}>
            {tag.label}
          </AppText>
        </View>
      ) : null}
      {inSidebar && !elsewhere ? null : <Icon name="chevronRight" size={16} color={colors.mu2} />}
    </Pressable>
  );
}
