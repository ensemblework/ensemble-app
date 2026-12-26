import { Alert, Pressable, View } from 'react-native';

import { childAtWork, childStateWords, findingCounts, planProgress, rankFindings, teamRound, teamSummary } from '@/api/hub/roles-model';
import { useStopTeam } from '@/api/hub/roles';
import type { TeamChild, TeamPlanStep, TeamReport, ThreadDetail } from '@/api/hub/threads';
import { AgentLogo } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { ChoiceSheet } from '@/components/choice-sheet';
import { Icon } from '@/components/icon';
import { MarkdownView } from '@/components/markdown-view';
import { useOpenDetail } from '@/components/split-view';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { LiveDot } from './live-motion';

/**
 * A thread's team, as the web's Agents tab shows it (`components/code/team-strip.tsx` and the right
 * panel's Team, `team-panel.tsx`): over the composer, a strip with the round, how the roles stand and
 * Stop team; its sheet has the lead's plan, each role's thread (opens it) and the roles' reports,
 * newest first, with what each found ranked Critical, Important, Minor. A role's own thread instead
 * says which role it is and whose team it works for.
 */

/** Whether the thread leads a team: it has roles' threads, or the lead kept a plan. */
export function leadsTeam(detail: ThreadDetail | undefined): boolean {
  return Boolean(detail && ((detail.children?.length ?? 0) > 0 || (detail.plan?.length ?? 0) > 0));
}

export function TeamStrip({ threadId, detail, onOpen }: { threadId: string; detail: ThreadDetail; onOpen: () => void }) {
  const stop = useStopTeam(threadId);
  const children = detail.children ?? [];
  const atWork = children.some((child) => childAtWork(child.state));
  const needs = children.some((child) => child.state === 'needs_you');
  const round = teamRound(children);
  const line = [round > 1 ? `Round ${round}` : null, teamSummary(children)].filter(Boolean).join(' · ');
  function stopTeam() {
    Alert.alert('Stop the team?', 'The roles at work stop. What they did so far is kept, and the lead goes on.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Stop team',
        style: 'destructive',
        onPress: () => {
          haptics.tap();
          stop.mutate(undefined, { onError: (error) => Alert.alert("Couldn't stop the team", error instanceof Error ? error.message : 'Try again.') });
        },
      },
    ]);
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Team: ${line}. Opens the team`}
        onPress={() => {
          haptics.tap();
          onOpen();
        }}
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.xs,
          minHeight: 36,
          paddingHorizontal: space.sm,
          borderRadius: radius.capsule,
          borderWidth: 1,
          borderColor: needs ? colors.amberLine : atWork ? colors.liveChipLine : colors.line,
          backgroundColor: pressed ? colors.s2 : needs ? colors.amberGlow : atWork ? colors.liveChip : colors.s1,
        })}>
        {atWork ? <LiveDot color={needs ? colors.amber : colors.blue} /> : <Icon name="group" size={14} color={colors.mu} />}
        <AppText variant="caption" color="tx" numberOfLines={1} style={{ flexShrink: 1 }}>
          {`Team · ${line}`}
        </AppText>
        <View style={{ flex: 1 }} />
        <Icon name="chevronUp" size={12} color={colors.mu2} />
      </Pressable>
      {atWork ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Stop team"
          accessibilityState={{ busy: stop.isPending }}
          disabled={stop.isPending}
          onPress={stopTeam}
          style={({ pressed }) => ({ height: 36, paddingHorizontal: space.sm, borderRadius: radius.capsule, borderWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.s2 : colors.s1, justifyContent: 'center' })}>
          <AppText variant="caption" color="tx">
            {stop.isPending ? 'Stopping…' : 'Stop team'}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The team's sheet: the plan, the roles' threads and their reports. */
export function TeamPanelSheet({ visible, detail, leadName, onClose }: { visible: boolean; detail: ThreadDetail | undefined; leadName: string | null; onClose: () => void }) {
  const open = useOpenDetail();
  const children = detail?.children ?? [];
  const plan = detail?.plan ?? [];
  const reports = detail?.reports ?? [];
  const wakes = detail?.wakes;
  const subtitle = [leadName ? `Lead: ${leadName}` : 'Lead: this thread’s agent', teamSummary(children)].join(' · ');
  return (
    <ChoiceSheet visible={visible} title="Team" subtitle={subtitle} closeLabel="Done" onClose={onClose} maxHeight="88%">
      {wakes && wakes.count >= wakes.max ? (
        <Notice text={`The team paused after ${wakes.max} wakes since your last message. Read the reports, then message the lead to go on.`} />
      ) : null}
      {plan.length ? (
        <Section title="Plan" note={planProgress(plan)}>
          {plan.map((step, index) => (
            <PlanRow key={`${index}-${step.title}`} step={step} />
          ))}
        </Section>
      ) : null}
      <Section title="Roles" note={children.length ? null : 'The lead has not handed out a step yet.'}>
        {children.map((child) => (
          <ChildRow
            key={child.id}
            child={child}
            onPress={() => {
              haptics.select();
              onClose();
              open({ pathname: '/agents/[threadId]', params: { threadId: child.id } });
            }}
          />
        ))}
      </Section>
      {reports.length ? (
        <Section title="Reports" note={`${reports.length} ${reports.length === 1 ? 'report' : 'reports'}, newest first`}>
          {reports.map((report) => (
            <ReportCard key={report.jobId} report={report} />
          ))}
        </Section>
      ) : null}
    </ChoiceSheet>
  );
}

function Section({ title, note, children }: { title: string; note: string | null; children: React.ReactNode }) {
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: space.md, gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm, paddingHorizontal: space.xl }}>
        <AppText variant="meta" style={{ fontWeight: '600' }} accessibilityRole="header">
          {title}
        </AppText>
        {note ? (
          <AppText variant="caption" color="mu2" style={{ flexShrink: 1 }}>
            {note}
          </AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <View style={{ marginHorizontal: space.xl, marginBottom: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.amberGlow, borderWidth: 1, borderColor: colors.amberLine }}>
      <AppText variant="caption" color="tx">
        {text}
      </AppText>
    </View>
  );
}

function PlanRow({ step }: { step: TeamPlanStep }) {
  const done = step.status === 'done';
  const doing = step.status === 'doing';
  return (
    <View accessible accessibilityLabel={`${step.title}, ${done ? 'done' : doing ? 'in progress' : 'to do'}${step.roles.length ? `, ${step.roles.join(', ')}` : ''}`} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingHorizontal: space.xl }}>
      <View style={{ paddingTop: 2 }}>
        {done ? <Icon name="check" size={14} color={colors.green} /> : doing ? <LiveDot color={colors.blue} /> : <Icon name="circle" size={14} color={colors.mu2} />}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="callout" style={{ color: done ? colors.mu : colors.tx }}>
          {step.title}
        </AppText>
        {step.roles.length ? <AppText variant="caption">{step.roles.join(', ')}</AppText> : null}
      </View>
    </View>
  );
}

function ChildRow({ child, onPress }: { child: TeamChild; onPress: () => void }) {
  const needs = child.state === 'needs_you';
  const line = child.lastLine ?? childStateWords(child.state);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${child.role.name}: ${child.title}. ${childStateWords(child.state)}. Opens its thread`}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.sm, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
      <AgentLogo engine={child.agent ?? null} size={30} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <AppText variant="itemTitle" numberOfLines={1} style={{ flexShrink: 1 }}>
            {child.role.name}
          </AppText>
          <AppText variant="caption" color={needs ? 'amber' : child.state === 'failed' ? 'red' : 'mu'}>
            {childStateWords(child.state)}
            {child.round > 1 ? ` · round ${child.round}` : ''}
          </AppText>
        </View>
        <AppText variant="caption" numberOfLines={2}>
          {child.title === line ? line : `${child.title} · ${line}`}
        </AppText>
        {child.backup ? (
          <AppText variant="caption" color="mu2" numberOfLines={2}>
            {`On its backup agent: ${child.backup}`}
          </AppText>
        ) : null}
      </View>
      <Icon name="chevronRight" size={14} color={colors.mu2} />
    </Pressable>
  );
}

/** One role's report: who, which round, what it found (ranked) and its text, folded to its start. */
function ReportCard({ report }: { report: TeamReport }) {
  const findings = rankFindings(report.findings);
  const counts = findingCounts(findings);
  return (
    <View style={{ marginHorizontal: space.xl, padding: space.md, gap: space.xs, borderRadius: radius.md, backgroundColor: colors.s2, borderCurve: 'continuous' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
        <AgentLogo engine={report.agent ?? null} size={20} />
        <AppText variant="callout" style={{ fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>
          {report.role}
        </AppText>
        <AppText variant="caption" color="mu2">
          {`Round ${report.round}${report.outcome ? ` · ${outcomeWords(report.outcome)}` : ''}`}
        </AppText>
      </View>
      {counts ? (
        <AppText variant="caption" color={findings.some((row) => row.severity === 'critical') ? 'red' : 'mu'}>
          {`Found ${counts}`}
        </AppText>
      ) : null}
      {findings.slice(0, 6).map((finding, index) => (
        <View key={`${index}-${finding.text}`} style={{ flexDirection: 'row', gap: space.xs }}>
          <AppText variant="caption" style={{ color: finding.severity === 'critical' ? colors.red : finding.severity === 'important' ? colors.amber : colors.mu, fontWeight: '600' }}>
            {`${finding.severity.charAt(0).toUpperCase()}${finding.severity.slice(1)}`}
          </AppText>
          <AppText variant="caption" color="tx" style={{ flex: 1 }}>
            {finding.file ? `${finding.text} (${finding.file}${finding.line ? `:${finding.line}` : ''})` : finding.text}
          </AppText>
        </View>
      ))}
      {report.text.trim() ? <MarkdownView source={clip(report.text.trim(), REPORT_FOLD)} gap={8} recordCards={false} /> : null}
    </View>
  );
}

/** A long report shows its start here; the whole of it is in the role's own thread. */
const REPORT_FOLD = 900;

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

function outcomeWords(outcome: string): string {
  const words: Record<string, string> = { succeeded: 'done', done: 'done', failed: 'failed', cancelled: 'stopped', stopped: 'stopped', interrupted: 'interrupted', blocked: 'blocked' };
  return words[outcome] ?? outcome;
}

/** A role's own thread: which role it is, and the lead's thread it works for (opens it). */
export function RoleBanner({ role, parent }: { role: string | null; parent: { id: string; title: string } | null }) {
  const open = useOpenDetail();
  if (!role && !parent) return null;
  const text = role && parent ? `${role} in the team of ${parent.title}` : role ? `Works as ${role}` : `In the team of ${parent!.title}`;
  return (
    <Pressable
      accessibilityRole={parent ? 'button' : 'text'}
      accessibilityLabel={parent ? `${text}. Opens the lead's thread` : text}
      disabled={!parent}
      onPress={() => {
        if (!parent) return;
        haptics.select();
        open({ pathname: '/agents/[threadId]', params: { threadId: parent.id } });
      }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.xs, alignSelf: 'center', maxWidth: '100%', minHeight: 32, paddingHorizontal: space.sm, borderRadius: radius.capsule, backgroundColor: pressed ? colors.s2 : colors.s1, borderWidth: 1, borderColor: colors.line })}>
      <Icon name="group" size={13} color={colors.mu} />
      <AppText variant="caption" color="tx" numberOfLines={1} style={{ flexShrink: 1 }}>
        {text}
      </AppText>
      {parent ? <Icon name="chevronRight" size={12} color={colors.mu2} /> : null}
    </Pressable>
  );
}
