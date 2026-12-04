import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { config } from '@/api/config';
import { useCreditsPerDay, useUsage, type PlanUsage, type UsageWindow } from '@/api/hub/metrics';
import { agentMonogram, barFill, chartSummary, clampPercent, creditBars, formatCredits, planLine, resetLabel, splitPlans, usageTone, windowLabel, type UsageTone } from '@/api/hub/metrics-view';
import { AppText } from '@/components/app-text';
import { Avatar, type AgentKind } from '@/components/avatar';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { colors, radius, space } from '@/theme';

import { Card, ScreenTitle, SectionLabel, StateBlock } from './ui';

const TONE: Record<UsageTone, string> = { green: colors.green, amber: colors.amber, red: colors.red };
const AGENT_KIND: Record<string, AgentKind> = { claude: 'claude-code', 'claude-code': 'claude-code', codex: 'codex', cursor: 'cursor', copilot: 'copilot' };

/**
 * Metrics, from design/06-more/05-metrics.png: each connected agent's plan
 * limits, how much is used, when it resets, and one small chart (credits per
 * day). Not the web's full Metrics page (product rule 8).
 */
export function MetricsScreen() {
  const usage = useUsage();
  const credits = useCreditsPerDay(7);
  const [pulling, setPulling] = useState(false);
  const split = useMemo(() => splitPlans(usage.data?.plans ?? []), [usage.data]);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingBottom: 60 }}
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          onRefresh={() => {
            setPulling(true);
            void Promise.allSettled([usage.refetch(), credits.refetch()]).finally(() => setPulling(false));
          }}
          tintColor={colors.tx2}
        />
      }>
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
          <>
            {split.cards.map((plan) => (
              <PlanCard key={`${plan.agent}-${plan.computer?.id ?? ''}`} plan={plan} />
            ))}
            {split.rows.length > 0 ? (
              <Card style={{ paddingHorizontal: space.lg, paddingVertical: space.xs }}>
                {split.rows.map((plan, index) => (
                  <CompactPlanRow key={`${plan.agent}-${plan.computer?.id ?? ''}`} plan={plan} divider={index > 0} />
                ))}
              </Card>
            ) : null}
          </>
        )}

        <CreditsChart days={credits.data} loading={credits.isPending} failed={credits.isError} onRetry={() => void credits.refetch()} />
      </View>
    </ScrollView>
  );
}

function AgentMark({ plan, size }: { plan: PlanUsage; size: number }) {
  const kind = AGENT_KIND[plan.agent.toLowerCase()];
  if (kind) return <Avatar kind="agent" agent={kind} size={size} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center' }}>
      <AppText style={{ color: colors.tx, fontSize: size * 0.36, fontWeight: '700' }}>{agentMonogram(plan.agent, plan.label)}</AppText>
    </View>
  );
}

function PlanCard({ plan }: { plan: PlanUsage }) {
  const line = planLine(plan.plan);
  return (
    <Card style={{ paddingHorizontal: space.lg, paddingVertical: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.sm }}>
        <AgentMark plan={plan} size={34} />
        <View style={{ flex: 1 }}>
          <AppText variant="rowTitle" style={{ color: colors.tx }} numberOfLines={1}>
            {plan.label}
          </AppText>
          {line ? (
            <AppText variant="caption" style={{ color: colors.mu }} numberOfLines={1}>
              {line}
            </AppText>
          ) : null}
        </View>
      </View>
      {plan.windows.map((window) => (
        <UsageRow key={window.id} label={windowLabel(window)} window={window} />
      ))}
    </Card>
  );
}

function CompactPlanRow({ plan, divider }: { plan: PlanUsage; divider: boolean }) {
  const window = plan.windows[0];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44, borderTopWidth: divider ? 1 : 0, borderTopColor: colors.line }}>
      <AgentMark plan={plan} size={28} />
      <AppText variant="chipTitle" style={{ width: window ? 70 : undefined, color: colors.tx }} numberOfLines={1}>
        {plan.label}
      </AppText>
      {window ? (
        <UsageBar window={window} />
      ) : (
        <AppText variant="meta" style={{ flex: 1, color: colors.mu2 }} numberOfLines={2}>
          {plan.note ?? 'Plan usage not reported'}
        </AppText>
      )}
    </View>
  );
}

function UsageRow({ label, window }: { label: string; window: UsageWindow }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 32 }}>
      <AppText variant="small" style={{ width: 62, color: colors.tx2 }} numberOfLines={1}>
        {label}
      </AppText>
      <UsageBar window={window} label={label} />
    </View>
  );
}

/** The bar, the percent and the reset time. Colour is never alone: the percent is written beside it. */
function UsageBar({ window, label }: { window: UsageWindow; label?: string }) {
  const percent = clampPercent(window.usedPercent);
  const reset = resetLabel(window.resetsAt);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${label ?? windowLabel(window)}: ${percent}% used${reset ? `, ${reset}` : ''}`}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <View style={{ flex: 1, height: 6, borderRadius: radius.bar, backgroundColor: colors.s2, overflow: 'hidden' }}>
        <View style={{ width: `${barFill(percent)}%`, height: '100%', borderRadius: radius.bar, backgroundColor: TONE[usageTone(percent)] }} />
      </View>
      <AppText variant="figure" style={{ width: 36, textAlign: 'right', color: colors.tx }}>{percent}%</AppText>
      <AppText variant="label" style={{ width: 84, textAlign: 'right', color: colors.mu2 }} numberOfLines={1}>
        {reset}
      </AppText>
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
          <Pressable accessibilityRole="button" onPress={onRetry} style={{ height: 50, alignItems: 'center', justifyContent: 'center' }}>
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
                  onPress={() => setPicked(picked === index ? null : index)}
                  hitSlop={{ top: 20, bottom: 24 }}
                  style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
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
