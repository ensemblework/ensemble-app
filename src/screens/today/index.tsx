import { Link, Stack } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { config } from '@/api/config';
import { useShell } from '@/api/hub/shell';
import { useMorningBrief, useTodayHome } from '@/api/hub/today';
import { todayView, type TodayView } from '@/api/hub/today-view';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { Chip } from '@/components/chip';
import { GlassButton } from '@/components/glass-button';
import { Icon } from '@/components/icon';
import { SectionHeader } from '@/components/section-header';
import { mockToday } from '@/mocks/today';
import { colors, radius, space } from '@/theme';

/**
 * Today: the morning glance. Built from design/01-today/01-today.png
 * (and 02-today-full-scroll.png for the sections below the fold).
 *
 * Greeting, glance, pinned, brief and focus read `GET /api/today/home` and
 * `GET /api/brief/today`. Mock mode still draws `mockToday`. Pinned cards are
 * titles only: the app does not render emoji icons.
 * Not built yet: Triage, Reminders, Agents at work, Your week.
 */
export function TodayScreen() {
  const shell = useShell();
  const home = useTodayHome();
  const brief = useMorningBrief();
  const waiting = shell.data?.needsMe ?? 0;
  const view = config.useMocks ? mockToday : home.data ? todayView(home.data, brief.data ?? null) : null;
  const loading = !view && (home.isPending || brief.isPending);
  const failed = !view && (home.isError || brief.isError);

  function reload() {
    void home.refetch();
    void brief.refetch();
    void shell.refetch();
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Link href="/account" asChild>
              <Pressable accessibilityLabel="Account">
                <Avatar kind="person" initial="A" size={40} />
              </Pressable>
            </Link>
          ),
          headerRight: () => <GlassButton icon="bell" label="Notifications" />,
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={!config.useMocks && (home.isRefetching || brief.isRefetching)} onRefresh={reload} tintColor={colors.tx2} />}>
        <View style={{ paddingHorizontal: space.screen, gap: 2 }}>
          <AppText variant="largeTitle">{greeting()}</AppText>
          <AppText variant="callout" style={{ color: colors.mu }}>
            {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </AppText>
        </View>

        {loading ? (
          <AppText variant="callout" style={{ color: colors.mu, paddingHorizontal: space.screen, paddingTop: space.xl }}>
            Loading Today
          </AppText>
        ) : null}

        {failed ? (
          <View style={{ paddingHorizontal: space.screen, paddingTop: space.xl, gap: space.sm }}>
            <AppText variant="callout" style={{ color: colors.mu }}>
              Could not load Today.
            </AppText>
            <Pressable accessibilityRole="button" onPress={reload}>
              <AppText variant="headline">Try again</AppText>
            </Pressable>
          </View>
        ) : null}

        {view ? <TodayBody view={view} waiting={waiting} /> : null}
      </ScrollView>
    </>
  );
}

function TodayBody({ view, waiting }: { view: TodayView; waiting: number }) {
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.screen, paddingTop: space.xl }}>
        <Chip count={view.glance.open} label="open" />
        <Chip count={view.glance.dueToday} label="due today" />
        <Chip count={view.glance.overdue} label="overdue" tone="danger" />
        <Chip count={view.glance.agents} label="agents" />
      </ScrollView>

      {waiting > 0 ? (
        <Link href="/needs-me" asChild>
          <Pressable
            accessibilityRole="button"
            style={{
              marginHorizontal: space.screen,
              marginTop: space.lg,
              padding: space.lg,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.md,
              borderRadius: radius.xl,
              borderCurve: 'continuous',
              backgroundColor: colors.s1,
              borderWidth: 1,
              borderColor: 'rgba(245,165,36,0.25)',
            }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.amber }} />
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

      <SectionHeader title="Pinned" action="Pin to Today" />
      {view.pinned.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingHorizontal: space.screen, paddingTop: space.md }}>
          {view.pinned.map((item) => (
            <View key={item.id} style={{ width: 130, height: 84, padding: space.md, justifyContent: 'flex-end', borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.s1 }}>
              <AppText variant="headline" numberOfLines={2} style={{ fontSize: 15 }}>
                {item.title}
              </AppText>
            </View>
          ))}
        </ScrollView>
      ) : (
        <AppText variant="callout" style={{ color: colors.mu, paddingHorizontal: space.screen, paddingTop: space.md }}>
          Nothing pinned.
        </AppText>
      )}

      <SectionHeader title="Morning brief" action={view.brief.time} />
      <View style={{ marginHorizontal: space.screen, marginTop: space.md, padding: space.lg, borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: colors.s1 }}>
        <AppText variant="callout" selectable style={{ lineHeight: 22, color: view.brief.text ? colors.tx : colors.mu }}>
          {view.brief.text ? view.brief.text : 'No brief yet.'}
        </AppText>
      </View>

      <SectionHeader title="Focus now" action={view.focus.length > 0 ? `Next ${view.focus.length}` : undefined} />
      <View style={{ marginHorizontal: space.screen, marginTop: space.md, borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: colors.s1 }}>
        {view.focus.length > 0 ? (
          view.focus.map((item, index) => (
            <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line }}>
              <Icon name="circle" size={22} color={colors.mu2} />
              <View style={{ flex: 1 }}>
                <AppText variant="body">{item.title}</AppText>
                {item.meta ? <AppText variant="meta">{item.meta}</AppText> : null}
              </View>
            </View>
          ))
        ) : (
          <AppText variant="callout" style={{ color: colors.mu, padding: space.lg }}>
            Nothing in focus.
          </AppText>
        )}
      </View>
    </>
  );
}

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}
