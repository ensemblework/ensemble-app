import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { config } from '@/api/config';
import { useTriage, type TriageAction } from '@/api/hub/today';
import type { TodayView } from '@/api/hub/today-view';
import { useLiveWork } from '@/api/hub/today-work';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { SectionHeader } from '@/components/section-header';
import { openInTab } from '@/components/split-view';
import { ErrorText } from '@/screens/needs-me/cards';
import { PillButton } from '@/screens/needs-me/pill-button';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * Today below the fold (design/01-today/02-today-full-scroll.png, v5-today-full-scroll.html):
 * Triage, Reminders, Agents at work, Your week.
 */

const card = {
  marginHorizontal: space.screen,
  marginTop: space.md,
  borderRadius: radius.xl,
  borderCurve: 'continuous',
  backgroundColor: colors.s1,
  borderWidth: 1,
  borderColor: colors.line,
} as const;

/** One proposal at a time: Add to board or Later, and the next one comes up. */
export function TriageSection({ triage }: { triage: TodayView['triage'] }) {
  const move = useTriage();
  // Hidden at once, before the server answers; back if it fails.
  const [moved, setMoved] = useState<string[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const items = triage.items.filter((item) => !moved.includes(item.id));
  // A move the cache already shows has left `triage` too: count only the ones still in it.
  const left = Math.max(0, triage.count - (triage.items.length - items.length));
  const next = items[0];

  function act(id: string, action: TriageAction) {
    setFailed(null);
    setMoved((current) => [...current, id]);
    // `mutateAsync`: each move settles on its own, also when several are made quickly.
    move.mutateAsync({ id, action }).then(
      () => {
        if (action === 'add') haptics.success();
        // The cache has the move now; a proposal put off with Later can come back tomorrow.
        // Mock mode draws a fixed list, so the card stays hidden there.
        if (!config.useMocks) setMoved((current) => current.filter((known) => known !== id));
      },
      (error: Error) => {
        haptics.error();
        setMoved((current) => current.filter((known) => known !== id));
        setFailed(error.message || "Couldn't move it. Try again.");
      },
    );
  }

  return (
    <>
      <SectionHeader title="Triage" action={left > 0 ? `${left} proposed` : undefined} />
      <View style={[card, { paddingVertical: 14, paddingHorizontal: space.lg }]}>
        {next ? (
          <>
            <AppText variant="cardTitle">{next.title}</AppText>
            <AppText variant="caption" style={{ marginTop: 2 }}>
              {next.by}
            </AppText>
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
              <PillButton size="sm" tone="light" label="Add to board" accessibilityLabel={`Add ${next.title} to the board`} onPress={() => act(next.id, 'add')} />
              <PillButton size="sm" label="Later" accessibilityLabel={`Put ${next.title} off until tomorrow`} onPress={() => act(next.id, 'later')} />
            </View>
          </>
        ) : (
          <AppText variant="callout" style={{ color: colors.mu }}>
            {left > 0 ? 'More proposals are on your board.' : 'No proposals waiting.'}
          </AppText>
        )}
        <ErrorText error={failed} />
      </View>
    </>
  );
}

export function RemindersSection({ reminders }: { reminders: TodayView['reminders'] }) {
  return (
    <>
      <SectionHeader title="Reminders" action={reminders.count > 0 ? String(reminders.count) : undefined} />
      <View style={[card, { paddingVertical: space.xxs, paddingHorizontal: space.lg }]}>
        {reminders.items.length > 0 ? (
          reminders.items.map((reminder, index) => (
            <View
              key={reminder.id}
              accessible
              accessibilityLabel={`${reminder.title}, ${reminder.when}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingVertical: space.xs, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line }}>
              <Icon name="clock" size={19} color={colors.mu} />
              <View style={{ flex: 1 }}>
                <AppText variant="cardTitle" style={{ fontWeight: '500' }}>
                  {reminder.title}
                </AppText>
                <AppText variant="caption" style={{ marginTop: 1 }}>
                  {reminder.when}
                </AppText>
              </View>
            </View>
          ))
        ) : (
          <AppText variant="callout" style={{ color: colors.mu, paddingVertical: space.md }}>
            No reminders.
          </AppText>
        )}
      </View>
    </>
  );
}

/** Running and queued runs, what needs you (amber: Needs you only), and who runs them. Runs opens More's Runs. */
export function AgentsAtWorkSection({ waiting }: { waiting: number }) {
  const router = useRouter();
  const work = useLiveWork();
  const glance = work.data;
  return (
    <>
      <SectionHeader title="Agents at work" action="Runs" chevron onActionPress={() => openInTab('/more/runs', () => router.push('/more/runs', { withAnchor: true }))} />
      <View style={[card, { paddingVertical: 14, paddingHorizontal: space.lg }]}>
        {work.isPending ? (
          <View style={{ gap: space.md }}>
            <LoadingSkeleton height={40} />
            <LoadingSkeleton height={28} width="60%" />
          </View>
        ) : work.isError && !glance ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              haptics.tap();
              void work.refetch();
            }}
            style={{ minHeight: 44, justifyContent: 'center' }}>
            <AppText variant="callout" style={{ color: colors.mu }}>
              {"Couldn't load your runs. Tap to try again."}
            </AppText>
          </Pressable>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Stat value={glance?.running ?? 0} label="Running" />
              <Stat value={glance?.queued ?? 0} label="Queued" />
              <Stat value={waiting} label="Need you" amber={waiting > 0} />
            </View>
            {glance && glance.agents.length > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14 }}>
                {glance.agents.map((agent, index) => (
                  <View key={agent} style={{ marginLeft: index === 0 ? 0 : -6, borderRadius: radius.capsule, borderWidth: 2, borderColor: colors.s1 }}>
                    <Avatar kind="agent" agent={agent} size={28} />
                  </View>
                ))}
                {glance.computer ? (
                  <AppText variant="meta" numberOfLines={1} style={{ marginLeft: 10, flexShrink: 1 }}>
                    on {glance.computer}
                  </AppText>
                ) : null}
              </View>
            ) : null}
          </>
        )}
      </View>
    </>
  );
}

function Stat({ value, label, amber }: { value: number; label: string; amber?: boolean }) {
  return (
    <View style={{ flex: 1 }} accessible accessibilityLabel={`${value} ${label.toLowerCase()}`}>
      <AppText variant="title" style={{ color: amber ? colors.amber : colors.tx, fontVariant: ['tabular-nums'] }}>
        {value}
      </AppText>
      <AppText variant="caption">{label}</AppText>
    </View>
  );
}

const BAR_AREA = 64;
/** On a wide iPad window the week has room to read at a glance. */
const BAR_AREA_TALL = 150;

/** Tasks finished on each of the last seven days; today is the white bar. Recap opens More's Weekly recap. */
export function YourWeekSection({ week, tall = false }: { week: TodayView['week']; tall?: boolean }) {
  const router = useRouter();
  const area = tall ? BAR_AREA_TALL : BAR_AREA;
  const most = Math.max(1, ...week.days.map((day) => day.finished));
  const summary = [
    week.finished > 0 ? `${week.finished} ${week.finished === 1 ? 'task' : 'tasks'} finished` : 'Nothing finished this week yet',
    week.streak > 0 ? `${week.streak}-day streak` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const spoken = week.days.map((day) => `${day.today ? 'today' : weekdayName(day.date)} ${day.finished}`).join(', ');
  return (
    <>
      <SectionHeader title="Your week" action="Recap" chevron onActionPress={() => openInTab('/more/recap', () => router.push('/more/recap', { withAnchor: true }))} />
      <View style={[card, { paddingVertical: 14, paddingHorizontal: space.lg }]}>
        <View accessible accessibilityLabel={`Tasks finished each day: ${spoken}`} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, height: area, paddingHorizontal: space.xxs }}>
          {week.days.map((day) => (
            <View
              key={day.date}
              style={{
                flex: 1,
                height: Math.max(4, Math.round((day.finished / most) * area * 0.9)),
                borderTopLeftRadius: radius.xs,
                borderTopRightRadius: radius.xs,
                borderBottomLeftRadius: radius.xs / 2,
                borderBottomRightRadius: radius.xs / 2,
                backgroundColor: day.today ? colors.tx : colors.s3,
              }}
            />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: space.sm, paddingTop: space.xs, paddingHorizontal: space.xxs }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {week.days.map((day) => (
            <AppText key={day.date} variant="time" style={{ flex: 1, textAlign: 'center' }}>
              {day.day}
            </AppText>
          ))}
        </View>
        <AppText variant="meta" style={{ marginTop: 10 }}>
          {summary}
        </AppText>
      </View>
    </>
  );
}

/** `2026-11-27` as "Friday", for the week chart's spoken label. */
function weekdayName(date: string): string {
  return new Date(`${date}T12:00:00.000Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
}
