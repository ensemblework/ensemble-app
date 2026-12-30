import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { config } from '@/api/config';
import { useCreditsPerDay, useUsage, type PlanUsage, type UsageWindow } from '@/api/hub/metrics';
import { barFill, chartSummary, countText, creditBars, formatCredits, percentText, planLine, planNote, resetText, sharedReset, usageTone, windowName, type UsageTone } from '@/api/hub/metrics-view';
import { AgentLogo } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { pressFeedback } from '@/components/press-feedback';
import { usePullRefresh } from '@/components/pull-refresh';
import { readableContent } from '@/components/readable-column';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { Card, ScreenTitle, SectionLabel, StateBlock } from './ui';
import { openLink } from './web';

const TONE: Record<UsageTone, string> = { green: colors.green, amber: colors.amber, red: colors.red };

/**
 * Metrics, from design/06-more/05-metrics.png: each connected agent's plan
 * limits, how much is used, when it resets, and one small chart (credits per
 * day). Not the web's full Metrics page (product rule 8). Each agent has its
 * own card, and each window is named as the server names it (the web's
 * Metrics does the same): Cursor's three monthly windows read "Monthly",
 * "Monthly · Cursor models" and "Monthly · Other models", never "Monthly" twice.
 */
export function MetricsScreen() {
  const usage = useUsage();
  const credits = useCreditsPerDay(7);
  const pull = usePullRefresh(() => Promise.allSettled([usage.refetch(), credits.refetch()]));
  // A computer's name only helps when plans come from more than one.
  const manyComputers = (usage.data?.computers.length ?? 0) > 1;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={[readableContent, { paddingBottom: 60 }]} refreshControl={<RefreshControl {...pull} />}>
      <ScreenTitle title="Metrics" subtitle={config.useMocks ? 'Agent limits and usage · mock data' : 'Agent limits and usage'} />
      <View style={{ paddingHorizontal: space.screen, paddingTop: space.xl, gap: 10 }}>
        {usage.isPending ? (
          [0, 1].map((i) => <LoadingSkeleton key={i} height={128} radius={radius.xl} />)
        ) : usage.isError ? (
          <StateBlock>
            <ErrorState title="Couldn't load usage" onRetry={() => void usage.refetch()} />
          </StateBlock>
        ) : usage.data.plans.length === 0 ? (
          <StateBlock>
            <EmptyState title="No usage to show" body="Limits show here while a paired computer with a signed-in agent is online." />
          </StateBlock>
        ) : (
          usage.data.plans.map((plan, index) => <PlanCard key={`${plan.agent}-${plan.computer?.id ?? ''}-${index}`} plan={plan} showComputer={manyComputers} />)
        )}

        <CreditsChart days={credits.data} loading={credits.isPending} failed={credits.isError} onRetry={() => void credits.refetch()} />
      </View>
    </ScrollView>
  );
}

/** One agent: its logo, name and plan, then each window, or why there are none. */
function PlanCard({ plan, showComputer }: { plan: PlanUsage; showComputer: boolean }) {
  const subtitle = [planLine(plan.plan), showComputer ? plan.computer?.name : null].filter(Boolean).join(' · ');
  const shared = sharedReset(plan.windows);
  const page = plan.windows.length === 0 && plan.usagePage && /^https?:\/\//i.test(plan.usagePage) ? plan.usagePage : null;
  return (
    <Card style={{ paddingHorizontal: space.lg, paddingVertical: 14, gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <AgentLogo engine={plan.agent} size={36} />
        <View style={{ flex: 1 }}>
          <AppText variant="rowTitle" style={{ color: colors.tx }}>
            {plan.label}
          </AppText>
          {subtitle ? <AppText variant="caption">{subtitle}</AppText> : null}
        </View>
      </View>
      {plan.windows.length > 0 ? (
        <>
          {plan.windows.map((window) => (
            <WindowRow key={window.id} window={window} showReset={!shared} />
          ))}
          {shared ? <AppText variant="meta">{resetText(shared)}</AppText> : null}
        </>
      ) : (
        <AppText variant="callout" style={{ color: colors.mu }}>
          {planNote(plan)}
        </AppText>
      )}
      {page ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${plan.label}'s usage page`}
          accessibilityHint="Opens in the browser"
          hitSlop={8}
          onPress={() => {
            haptics.tap();
            openLink(page);
          }}
          style={(state) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 32 }, pressFeedback(state)]}>
          <AppText variant="callout" style={{ color: colors.tx2 }}>
            Usage page
          </AppText>
          <Icon name="openExternal" size={13} color={colors.mu} />
        </Pressable>
      ) : null}
    </Card>
  );
}

/**
 * One window: its name and percent, the bar under them across the card, then
 * when it resets and the counts. Colour is never alone: the percent is written.
 */
function WindowRow({ window, showReset }: { window: UsageWindow; showReset: boolean }) {
  const name = windowName(window);
  const reset = showReset ? resetText(window.resetsAt) : '';
  const count = countText(window);
  const meta = [reset, count].filter(Boolean).join(' · ');
  const percent = Math.min(100, Math.max(0, window.usedPercent));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${name}: ${percentText(window.usedPercent)} used${meta ? `. ${meta}` : ''}`}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}
      style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.md }}>
        <AppText variant="callout" style={{ flex: 1, color: colors.tx2 }}>
          {name}
        </AppText>
        <AppText variant="figure" style={{ color: colors.tx }}>
          {percentText(window.usedPercent)}
        </AppText>
      </View>
      <View style={{ height: 6, borderRadius: radius.bar, backgroundColor: colors.s2, overflow: 'hidden' }}>
        <View style={{ width: `${barFill(percent)}%`, height: '100%', borderRadius: radius.bar, backgroundColor: TONE[usageTone(percent)] }} />
      </View>
      {meta ? <AppText variant="meta">{meta}</AppText> : null}
    </View>
  );
}

/** Credits per day for 7 days: one neutral series, today drawn light. Tap a bar for its value. */
function CreditsChart({ days, loading, failed, onRetry }: { days: Parameters<typeof creditBars>[0] | undefined; loading: boolean; failed: boolean; onRetry: () => void }) {
  const bars = useMemo(() => creditBars(days ?? []), [days]);
  const [picked, setPicked] = useState<number | null>(null);
  const shown = picked !== null ? bars[picked] : null;
  const note = shown
    ? `${new Date(`${shown.day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })} · ${formatCredits(shown.credits)}`
    : '7 days';

  return (
    <>
      <SectionLabel title="Credits per day" note={note} style={{ marginTop: space.lg }} />
      <Card style={{ paddingHorizontal: 14, paddingTop: space.md, paddingBottom: space.sm }}>
        {loading ? (
          <LoadingSkeleton height={50} />
        ) : failed ? (
          <Pressable accessibilityRole="button" onPress={onRetry} style={(state) => [{ height: 50, alignItems: 'center', justifyContent: 'center' }, pressFeedback(state)]}>
            <AppText variant="meta">Couldn&apos;t load credits. Tap to try again.</AppText>
          </Pressable>
        ) : bars.every((bar) => bar.credits === 0) ? (
          <View style={{ height: 50, alignItems: 'center', justifyContent: 'center' }}>
            <AppText variant="meta">No credits used this week.</AppText>
          </View>
        ) : (
          <View accessible accessibilityRole="image" accessibilityLabel={chartSummary(bars)}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, height: 50, paddingHorizontal: 4 }}>
              {bars.map((bar, index) => (
                <Pressable
                  key={bar.day}
                  onPress={() => {
                    haptics.select();
                    setPicked(picked === index ? null : index);
                  }}
                  hitSlop={{ top: 20, bottom: 24 }}
                  style={(state) => [{ flex: 1, height: '100%', justifyContent: 'flex-end' }, pressFeedback(state)]}>
                  <View
                    style={{
                      height: bar.credits > 0 ? `${Math.max(6, bar.height * 100)}%` : 3,
                      borderTopLeftRadius: radius.xs,
                      borderTopRightRadius: radius.xs,
                      borderBottomLeftRadius: radius.bar,
                      borderBottomRightRadius: radius.bar,
                      backgroundColor: bar.today ? colors.tx : picked === index ? colors.mu : colors.s3,
                    }}
                  />
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 4, paddingTop: 6 }}>
              {bars.map((bar) => (
                <AppText variant="time" key={bar.day} style={{ flex: 1, textAlign: 'center', color: colors.mu2 }}>
                  {bar.letter}
                </AppText>
              ))}
            </View>
          </View>
        )}
      </Card>
    </>
  );
}
