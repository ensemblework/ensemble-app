import { useQueryClient } from '@tanstack/react-query';
import { Link, Stack, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { config } from '@/api/config';
import { useShell } from '@/api/hub/shell';
import { useMorningBrief, usePinToday, useTodayHome } from '@/api/hub/today';
import { pinCandidates, todayView, type TodayView } from '@/api/hub/today-view';
import { ENSEMBLE_BOARD_ID } from '@/api/hub/pages-tree';
import { workKeys } from '@/api/hub/today-work';
import { AppText } from '@/components/app-text';
import { Chip } from '@/components/chip';
import { useAdaptive } from '@/components/adaptive';
import { ErrorState } from '@/components/error-state';
import { GlanceCard } from '@/components/glance-card';
import { GlassButton } from '@/components/glass-button';
import { headerRightButtons } from '@/components/header-buttons';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { SectionHeader } from '@/components/section-header';
import { usePullRefresh } from '@/components/pull-refresh';
import { readableContent } from '@/components/readable-column';
import { openInTab } from '@/components/split-view';
import { mockTodayView } from '@/mocks/today';
import { boardHref, pageHref } from '@/screens/pages/links';
import { MenuSheet } from '@/screens/pages/menu-sheet';
import { colors, radius, size, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { BriefCard } from './brief';
import { FocusCard } from './focus';
import { AgentsAtWorkSection, RemindersSection, TriageSection, YourWeekSection } from './sections';
import { PIN_TONES, TONES } from './tones';

/**
 * Today: the morning glance. Built from design/01-today/01-today.png
 * (and 02-today-full-scroll.png for the sections below the fold).
 *
 * Greeting, glance, pinned, brief, focus, triage, reminders and the week read
 * `GET /api/today/home` and `GET /api/brief/today`; the banner and "Need you"
 * read `GET /api/shell`; Agents at work reads `GET /api/workspace?live=1`.
 * Mock mode draws `mockToday`. Pinned tiles use a line icon when there is one
 * (the mock has them; the API sends none) and never an emoji. The banner and
 * the bell open Needs me; the avatar opens the account sheet; Runs and Recap
 * open More's screens. A pinned tile or a Focus row opens the task's page in
 * Pages; "Pin to Today" offers the open tasks to pin
 * (`todayFocus: "keep"`, as the web's task page does).
 */
export function TodayScreen() {
  const client = useQueryClient();
  const shell = useShell();
  const home = useTodayHome();
  const brief = useMorningBrief();
  const waiting = shell.data?.needsMe ?? 0;
  const view = useMemo(() => (!home.data ? null : config.useMocks ? mockTodayView(home.data) : todayView(home.data, brief.data ?? null)), [home.data, brief.data]);
  const loading = !view && home.isPending;
  const failed = !view && home.isError;
  const pin = usePinToday();
  const [picking, setPicking] = useState(false);
  const candidates = useMemo(() => (home.data ? pinCandidates(home.data) : []), [home.data]);

  function openPicker() {
    if (candidates.length) setPicking(true);
    else Alert.alert('Nothing to pin', 'Open tasks on your board that are not pinned yet show here.');
  }

  function pinTask(id: string) {
    pin.mutate(
      { id, pinned: true },
      {
        onSuccess: () => haptics.success(),
        onError: (error) => {
          haptics.error();
          Alert.alert("Couldn't pin it", error.message || 'Try again.');
        },
      },
    );
  }

  function reload() {
    return Promise.allSettled([home.refetch(), brief.refetch(), shell.refetch(), client.refetchQueries({ queryKey: workKeys.live })]);
  }
  // The spinner shows only for a pull, not for live-event or foreground refetches.
  const pull = usePullRefresh(reload);
  // iPad: a readable column, and two columns side by side once the window is wide (docs/SYSTEM_DESIGN.md §3).
  const { wide } = useAdaptive();

  return (
    <>
      <Stack.Screen
        options={{
          // The bell is Needs me, as on the web: it opens the same list as the banner.
          ...headerRightButtons(() => <GlassButton icon="bell" label={waiting > 0 ? `Needs me, ${waiting} waiting` : 'Needs me'} onPress={() => router.push('/needs-me')} />),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={[readableContent, { paddingBottom: 120 }, wide ? { maxWidth: TWO_COLUMNS } : null]}
        refreshControl={<RefreshControl {...pull} />}>
        <View style={{ paddingHorizontal: space.screen, gap: space.xxs }}>
          <AppText variant="largeTitle">{greeting().text}</AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <Icon name={greeting().icon} size={15} color={colors.mu} />
            <AppText variant="callout" style={{ color: colors.mu }}>
              {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            </AppText>
          </View>
        </View>

        {loading ? <TodayLoading /> : null}

        {failed ? (
          <View style={{ paddingTop: space.xxl }}>
            <ErrorState title="Couldn't load Today" onRetry={() => void reload()} />
          </View>
        ) : null}

        {view ? (
          <View style={wide ? { flexDirection: 'row', alignItems: 'flex-start' } : null}>
            <View style={wide ? { flex: 1, minWidth: 0 } : null}>
              <TodayBody view={view} waiting={waiting} briefLoading={!config.useMocks && brief.isPending} onPin={openPicker} />
            </View>
            <View style={wide ? { flex: 1, minWidth: 0 } : null}>
              <TriageSection triage={view.triage} />
              <RemindersSection reminders={view.reminders} />
              <AgentsAtWorkSection waiting={waiting} />
              <YourWeekSection week={view.week} tall={wide} />
            </View>
          </View>
        ) : null}
      </ScrollView>
      <MenuSheet
        visible={picking}
        title="Pin to Today"
        items={candidates.map((task) => ({ key: task.id, label: task.title }))}
        onSelect={pinTask}
        onClose={() => setPicking(false)}
      />
    </>
  );
}

/** The Ensemble board, in the Pages tab, with Pages' list under it so back reaches it. */
function openBoard() {
  const href = boardHref(ENSEMBLE_BOARD_ID);
  openInTab(href, () => router.push(href, { withAnchor: true }));
}

/** A task's page, in the Pages tab, with Pages' list under it so back reaches it. */
function openTask(id: string) {
  const href = pageHref({ kind: 'task', id });
  openInTab(href, () => router.push(href, { withAnchor: true }));
}

function TodayBody({ view, waiting, briefLoading, onPin }: { view: TodayView; waiting: number; briefLoading: boolean; onPin: () => void }) {
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.screen, paddingTop: space.xl }}>
        {/* As on the web's glance: the task counts open the board, the agents count opens Runs. */}
        <Chip count={view.glance.open} label="open" dot={colors.blue} onPress={openBoard} />
        <Chip count={view.glance.dueToday} label="due today" dot={colors.purple} onPress={openBoard} />
        <Chip count={view.glance.overdue} label="overdue" dot={colors.red} tone={view.glance.overdue > 0 ? 'danger' : 'default'} onPress={openBoard} />
        <Chip count={view.glance.agents} label="agents" dot={colors.green} onPress={() => openInTab('/more/runs', () => router.push('/more/runs', { withAnchor: true }))} />
      </ScrollView>

      {waiting > 0 ? (
        <Link href="/needs-me" asChild>
          <Pressable
            onPress={haptics.tap}
            accessibilityRole="button"
            accessibilityLabel={`${waiting} waiting on you. Allow, reply or apply.`}
            accessibilityHint="Opens Needs me"
            style={{
              marginHorizontal: space.screen,
              marginTop: space.lg,
              padding: space.lg,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.md,
              borderRadius: radius.xl,
              borderCurve: 'continuous',
              backgroundColor: colors.amberGlow,
              borderWidth: 1,
              borderColor: colors.amberLine,
            }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.amberSoft }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.amber }} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="headline">{waiting} waiting on you</AppText>
              <AppText variant="callout" style={{ color: colors.mu }}>
                Allow, reply or apply
              </AppText>
            </View>
            <Icon name="chevronRight" size={16} color={colors.tx2} />
          </Pressable>
        </Link>
      ) : null}

      <SectionHeader title="Pinned" icon="pin" iconColor={colors.purple} action="Pin to Today" onActionPress={onPin} />
      {view.pinned.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingHorizontal: space.screen, paddingTop: space.md }}>
          {view.pinned.map((item, index) => (
            <GlanceCard key={item.id} icon={item.icon ?? 'checkbox'} accent={TONES[PIN_TONES[index % PIN_TONES.length]!]} title={item.title} onPress={() => openTask(item.id)} />
          ))}
        </ScrollView>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Pin a task to Today"
          onPress={() => {
            haptics.tap();
            onPin();
          }}
          style={({ pressed }) => ({
            marginHorizontal: space.screen,
            marginTop: space.md,
            minHeight: 56,
            paddingHorizontal: space.lg,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.md,
            borderRadius: radius.pin,
            borderCurve: 'continuous',
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: colors.glassLine,
            backgroundColor: pressed ? colors.s1 : 'transparent',
          })}>
          <View style={{ width: 30, height: 30, borderRadius: radius.iconBox, alignItems: 'center', justifyContent: 'center', backgroundColor: TONES.purple.wash }}>
            <Icon name="add" size={16} color={TONES.purple.color} />
          </View>
          <AppText variant="callout" style={{ color: colors.mu, flex: 1 }}>
            Nothing pinned. Pin a task to keep it here.
          </AppText>
        </Pressable>
      )}

      <SectionHeader title="Morning brief" icon="sunrise" iconColor={colors.blue} action={view.brief.time} />
      <BriefCard text={view.brief.text} loading={briefLoading} />

      <SectionHeader title="Focus now" icon="target" iconColor={colors.green} action={view.focus.length > 0 ? `Next ${view.focus.length}` : undefined} />
      <FocusCard focus={view.focus} onOpen={openTask} />
    </>
  );
}

/** The glance chips and the pinned tiles, as shapes, while Today loads. */
function TodayLoading() {
  return (
    <View accessibilityLabel="Loading Today" style={{ paddingHorizontal: space.screen, paddingTop: space.xl, gap: space.xl }}>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {[86, 104, 92].map((width) => (
          <LoadingSkeleton key={width} height={36} width={width} radius={radius.capsule} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        {[0, 1].map((tile) => (
          <LoadingSkeleton key={tile} height={size.glanceHeight} width={size.glanceWidth} radius={radius.pin} />
        ))}
      </View>
      <LoadingSkeleton height={96} radius={radius.xl} />
    </View>
  );
}

/** Today's two columns on a wide iPad window, each a little under the readable width. */
const TWO_COLUMNS = size.readable * 2 - space.screen * 4;

function greeting(): { text: string; icon: 'sunrise' | 'sun' | 'moon' } {
  const hour = new Date().getHours();
  return hour < 12 ? { text: 'Good morning', icon: 'sunrise' } : hour < 18 ? { text: 'Good afternoon', icon: 'sun' } : { text: 'Good evening', icon: 'moon' };
}
