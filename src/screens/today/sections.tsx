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
import { pressFeedback } from '@/components/press-feedback';
import { SectionHeader } from '@/components/section-header';
import { openInTab } from '@/components/split-view';
import { ErrorText } from '@/screens/needs-me/cards';
import { PillButton } from '@/screens/needs-me/pill-button';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { TONES, type Tone } from './tones';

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
      <SectionHeader title="Triage" icon="inbox" iconColor={colors.purple} action={left > 0 ? `${left} proposed` : undefined} />
      <View style={[card, { paddingVertical: 14, paddingHorizontal: space.lg }]}>
        {next ? (
          <>
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <Well icon="inbox" tone="purple" />
              <View style={{ flex: 1 }}>
                <AppText variant="cardTitle">{next.title}</AppText>
                <AppText variant="caption" style={{ marginTop: 2 }}>
                  {next.by}
                </AppText>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md, paddingLeft: WELL + space.md }}>
              <PillButton size="sm" tone="light" label="Add to board" accessibilityLabel={`Add ${next.title} to the board`} onPress={() => act(next.id, 'add')} />
              <PillButton size="sm" label="Later" accessibilityLabel={`Put ${next.title} off until tomorrow`} onPress={() => act(next.id, 'later')} />
            </View>
          </>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Well icon="check" tone="green" />
            <AppText variant="callout" style={{ color: colors.mu, flex: 1 }}>
              {left > 0 ? 'More proposals are on your board.' : 'No proposals waiting.'}
            </AppText>
          </View>
        )}
        <ErrorText error={failed} />
      </View>
    </>
  );
}

export function RemindersSection({ reminders }: { reminders: TodayView['reminders'] }) {
  return (
    <>
      <SectionHeader title="Reminders" icon="clock" iconColor={colors.blue} action={reminders.count > 0 ? String(reminders.count) : undefined} />
      <View style={[card, { paddingVertical: space.xxs, paddingHorizontal: space.lg }]}>
        {reminders.items.length > 0 ? (
          reminders.items.map((reminder, index) => (
            <View
              key={reminder.id}
              accessible
              accessibilityLabel={`${reminder.title}, ${reminder.when}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingVertical: space.xs, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line }}>
              <Well icon="clock" tone={reminderTone(reminder.when)} />
              <View style={{ flex: 1 }}>
                <AppText variant="cardTitle" style={{ fontWeight: '500' }}>
                  {reminder.title}
                </AppText>
                <AppText variant="caption" style={{ marginTop: 1, color: reminderTone(reminder.when) === 'red' ? colors.red : colors.mu }}>
                  {reminder.when}
                </AppText>
              </View>
            </View>
          ))
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md }}>
            <Well icon="check" tone="green" />
            <AppText variant="callout" style={{ color: colors.mu, flex: 1 }}>
              No reminders.
            </AppText>
          </View>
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
      <SectionHeader title="Agents at work" icon="run" iconColor={colors.green} action="Runs" chevron onActionPress={() => openInTab('/more/runs', () => router.push('/more/runs', { withAnchor: true }))} />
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
            style={(state) => [{ minHeight: 44, justifyContent: 'center' }, pressFeedback(state)]}>
            <AppText variant="callout" style={{ color: colors.mu }}>
              {"Couldn't load your runs. Tap to try again."}
            </AppText>
          </Pressable>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Stat value={glance?.running ?? 0} label="Running" dot={colors.green} />
              <Stat value={glance?.queued ?? 0} label="Queued" dot={colors.blue} />
              <Stat value={waiting} label="Need you" dot={waiting > 0 ? colors.amber : colors.mu2} amber={waiting > 0} />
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

function Stat({ value, label, dot, amber }: { value: number; label: string; dot: string; amber?: boolean }) {
  return (
    <View
      style={{ flex: 1, paddingVertical: 10, paddingHorizontal: space.md, borderRadius: radius.sm, borderCurve: 'continuous', backgroundColor: amber ? colors.amberGlow : colors.s2 }}
      accessible
      accessibilityLabel={`${value} ${label.toLowerCase()}`}>
      <AppText variant="title" style={{ color: amber ? colors.amber : colors.tx, fontVariant: ['tabular-nums'] }}>
        {value}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} />
        <AppText variant="caption">{label}</AppText>
      </View>
    </View>
  );
}

const WELL = 32;

/** A small line icon in a soft tinted square: Triage, Reminders and the empty states. */
function Well({ icon, tone }: { icon: 'inbox' | 'clock' | 'check'; tone: Tone }) {
  return (
    <View style={{ width: WELL, height: WELL, borderRadius: radius.iconBox, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', backgroundColor: TONES[tone].wash }}>
      <Icon name={icon} size={16} color={TONES[tone].color} />
    </View>
  );
}

/** Overdue reminders in red, paused ones grey, the rest blue. */
function reminderTone(when: string): Tone {
  return /^overdue/i.test(when) ? 'red' : /^paused/i.test(when) ? 'neutral' : 'blue';
}

const BAR_AREA = 64;
/** On a wide iPad window the week has room to read at a glance. */
const BAR_AREA_TALL = 150;

/** Tasks finished on each of the last seven days; today is the white bar. Recap opens More's Weekly recap. */
export function YourWeekSection({ week, tall = false }: { week: TodayView['week']; tall?: boolean }) {
  const router = useRouter();
  const area = tall ? BAR_AREA_TALL : BAR_AREA;
  const most = Math.max(1, ...week.days.map((day) => day.finished));
  const finishedLine = week.finished > 0 ? `${week.finished} ${week.finished === 1 ? 'task' : 'tasks'} finished` : 'Nothing finished this week yet';
  const spoken = week.days.map((day) => `${day.today ? 'today' : weekdayName(day.date)} ${day.finished}`).join(', ');
  return (
    <>
      <SectionHeader title="Your week" icon="metrics" iconColor={colors.green} action="Recap" chevron onActionPress={() => openInTab('/more/recap', () => router.push('/more/recap', { withAnchor: true }))} />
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
                backgroundColor: day.today ? colors.green : day.finished > 0 ? colors.greenBar : colors.s3,
              }}
            />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: space.sm, paddingTop: space.xs, paddingHorizontal: space.xxs }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {week.days.map((day) => (
            <AppText key={day.date} variant="time" style={[{ flex: 1, textAlign: 'center' }, day.today ? { color: colors.green, fontWeight: '600' } : null]}>
              {day.day}
            </AppText>
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 10 }}>
          <AppText variant="meta" style={{ flexShrink: 1 }}>
            {finishedLine}
          </AppText>
          {week.streak > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 22, paddingHorizontal: 8, borderRadius: radius.tag, backgroundColor: colors.greenTint }}>
              <Icon name="check" size={11} color={colors.green} />
              <AppText variant="badge" style={{ color: colors.green, fontSize: 11.5 }}>
                {week.streak}-day streak
              </AppText>
            </View>
          ) : null}
        </View>
      </View>
    </>
  );
}

/** `2026-11-27` as "Friday", for the week chart's spoken label. */
function weekdayName(date: string): string {
  return new Date(`${date}T12:00:00.000Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
}
