import { Link, Stack } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { useShell } from '@/api/hub/shell';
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
 * REFERENCE SCREEN: this is the one screen built in the skeleton, to show the
 * patterns other screens follow (tokens, components, a query hook, mocks).
 * Still mock-only: glance, pinned, brief and focus read `mockToday`. Wire them
 * to `GET /api/today/home` and `GET /api/brief/today`.
 * Not built yet: Triage, Reminders, Agents at work, Your week.
 */
export function TodayScreen() {
  const shell = useShell();
  const today = mockToday;
  const waiting = shell.data?.needsMe ?? 0;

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
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={{ paddingHorizontal: space.screen, gap: 2 }}>
          <AppText variant="largeTitle">{greeting()}</AppText>
          <AppText variant="callout" style={{ color: colors.mu }}>
            {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </AppText>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.screen, paddingTop: space.xl }}>
          <Chip count={today.glance.open} label="open" />
          <Chip count={today.glance.dueToday} label="due today" />
          <Chip count={today.glance.overdue} label="overdue" tone="danger" />
          <Chip count={today.glance.agents} label="agents" />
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
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingHorizontal: space.screen, paddingTop: space.md }}>
          {today.pinned.map((p) => (
            <View key={p.id} style={{ width: 130, height: 84, padding: space.md, justifyContent: 'space-between', borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.s1 }}>
              <AppText style={{ fontSize: 22 }}>{p.emoji}</AppText>
              <AppText variant="headline" numberOfLines={2} style={{ fontSize: 15 }}>
                {p.title}
              </AppText>
            </View>
          ))}
        </ScrollView>

        <SectionHeader title="Morning brief" action={today.brief.time} />
        <View style={{ marginHorizontal: space.screen, marginTop: space.md, padding: space.lg, borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: colors.s1 }}>
          <AppText variant="callout" selectable style={{ lineHeight: 22 }}>
            {today.brief.text}
          </AppText>
        </View>

        <SectionHeader title="Focus now" action={`Next ${today.focus.length}`} />
        <View style={{ marginHorizontal: space.screen, marginTop: space.md, borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: colors.s1 }}>
          {today.focus.map((t, i) => (
            <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.line }}>
              <Icon name="circle" size={22} color={colors.mu2} />
              <View style={{ flex: 1 }}>
                <AppText variant="body">{t.title}</AppText>
                <AppText variant="meta">{t.meta}</AppText>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}
