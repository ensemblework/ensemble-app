import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { isLive, useJobLogs, useRun, useStopRun, type RunDetail } from '@/api/hub/runs';
import { agentKindOf } from '@/api/hub/decisions-view';
import { clockTime, dayTitle, formatDuration, runState, type RunState } from '@/api/hub/runs-view';
import { AgentGlyph, modelEngine } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { CodeView } from '@/components/code-view';
import { ErrorState } from '@/components/error-state';
import { HeaderCapsule } from '@/components/header-capsule';
import { Icon } from '@/components/icon';
import { LinkChip } from '@/components/link-chip';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { PropertyRow } from '@/components/property-row';
import { usePullRefresh } from '@/components/pull-refresh';
import { readableContent } from '@/components/readable-column';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { RunStatusMark } from './run-status';
import { Card, SectionLabel, StateBlock } from './ui';
import { openLink } from './web';

/** Lines of the log shown at once: the end of it, where the run is now. */
const LOG_LINES = 300;

const STATE_TEXT: Record<RunState, string> = { running: 'Running', done: 'Finished', failed: 'Failed', stopped: 'Stopped', waiting: 'Waiting on you' };

/**
 * One run (no design of its own; built in the Agents thread's style): the
 * header capsule with its status, what ran where, the steps, the files it
 * changed, its pull request, and the end of its log. View only; a run that
 * is still going can be stopped.
 */
export function RunScreen() {
  const { runId } = useLocalSearchParams<{ runId: string }>();
  const detail = useRun(runId ?? '');
  const run = detail.data?.run;
  const live = run ? isLive(run) : false;
  const logs = useJobLogs(run?.jobId, live);
  const state = run ? runState(run) : null;

  return (
    <>
      <Stack.Screen
        options={{
          headerTitle: () =>
            run ? <HeaderCapsule title={run.title} rightButtons={0} leading={<Avatar kind="agent" agent={agentKindOf(run.engineName) ?? 'ensemble'} size={30} />} status={state === 'running' ? 'working' : state === 'waiting' ? 'needs-you' : 'idle'} /> : null,
        }}
      />
      {detail.isPending ? (
        <View style={{ padding: space.screen, paddingTop: 120, gap: space.md }}>
          <LoadingSkeleton height={64} radius={radius.xl} />
          <LoadingSkeleton height={160} radius={radius.xl} />
        </View>
      ) : detail.isError || !detail.data ? (
        <StateBlock>
          <View style={{ paddingTop: 60 }}>
            <ErrorState
              title={detail.error instanceof ApiError && detail.error.status === 404 ? 'Run not found' : "Couldn't load this run"}
              body={detail.error instanceof ApiError && detail.error.status === 404 ? 'It may have been deleted.' : 'Check the connection and try again.'}
              onRetry={() => void detail.refetch()}
            />
          </View>
        </StateBlock>
      ) : (
        <RunBody detail={detail.data} logText={(logs.data ?? []).map((chunk) => chunk.text).join('')} logsLoading={logs.isPending && Boolean(run?.jobId)} onRefresh={() => Promise.allSettled([detail.refetch(), logs.refetch()])} />
      )}
    </>
  );
}

function RunBody({ detail, logText, logsLoading, onRefresh }: { detail: RunDetail; logText: string; logsLoading: boolean; onRefresh: () => Promise<unknown> }) {
  const { run, job } = detail;
  const insets = useSafeAreaInsets();
  const state = runState(run);
  const stop = useStopRun();
  const now = useNow(state === 'running');
  const end = run.endedAt ? new Date(run.endedAt).getTime() : now;
  const duration = formatDuration(end - new Date(run.startedAt).getTime());
  const added = job?.files.reduce((sum, f) => sum + f.added, 0) ?? 0;
  const removed = job?.files.reduce((sum, f) => sum + f.removed, 0) ?? 0;
  const pull = usePullRefresh(onRefresh);
  const tail = useMemo(() => logText.split('\n').slice(-LOG_LINES).join('\n').trimEnd(), [logText]);
  const where = run.where === 'server' || job?.where === 'server' ? 'Ensemble cloud' : (job?.deviceName ?? run.deviceName ?? 'This computer');

  function confirmStop() {
    const jobId = run.jobId;
    if (!jobId) return;
    Alert.alert('Stop this run?', 'The agent stops where it is. What it already did stays.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Stop',
        style: 'destructive',
        onPress: () =>
          stop.mutate(
            { runId: run.id, jobId },
            {
              onSuccess: () => haptics.success(),
              onError: (error) => {
                haptics.error();
                Alert.alert("Couldn't stop the run", error instanceof ApiError ? error.message : 'Check the connection and try again.');
              },
            },
          ),
      },
    ]);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readableContent, { paddingHorizontal: space.screen, paddingBottom: 140, paddingTop: space.sm }]}
        refreshControl={<RefreshControl {...pull} />}>
        <Card style={{ padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <RunStatusMark state={state} size={22} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="headline">{STATE_TEXT[state]}</AppText>
            <AppText variant="meta">
              {[`${dayTitle(run.startedAt)} ${clockTime(run.startedAt)}`, state === 'running' ? `${duration} so far` : duration].join(' · ')}
            </AppText>
          </View>
        </Card>

        {run.error && state !== 'done' ? (
          <Card style={{ marginTop: space.md, padding: space.lg, borderColor: colors.redLine }}>
            <AppText variant="callout" selectable>
              {run.error}
            </AppText>
          </Card>
        ) : null}

        <Card style={{ marginTop: space.md, paddingHorizontal: space.lg, paddingVertical: space.xs }}>
          <PropertyRow icon="ensemble" label="Agent" value={job?.engineName ?? run.engineName ?? 'Ensemble agent'} />
          {job?.modelUsed || run.model ? (
            <PropertyRow
              icon="ensemble"
              leading={<AgentGlyph engine={modelEngine(job?.modelUsed ?? run.model)} size={15} color={colors.mu2} />}
              label="Model"
              value={job?.modelUsed ?? run.model ?? ''}
            />
          ) : null}
          <PropertyRow icon="computer" label="Where" value={where} />
          {job?.folder ? <PropertyRow icon="folder" label="Folder" value={job.folder} /> : null}
          {job?.branch ? <PropertyRow icon="git" label="Branch" value={job.branch} /> : null}
        </Card>

        {run.steps.length > 0 ? (
          <>
            <SectionLabel title="Steps" note={`${run.steps.length}`} />
            <Card style={{ paddingHorizontal: space.lg, paddingVertical: space.xs }}>
              {run.steps.map((step, index) => (
                <View key={step.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44, borderTopWidth: index ? 1 : 0, borderTopColor: colors.line }}>
                  <StepMark status={step.status} />
                  <AppText variant="callout" style={{ flex: 1, color: step.status === 'skipped' ? colors.mu : colors.tx2 }} numberOfLines={2}>
                    {step.title}
                  </AppText>
                </View>
              ))}
            </Card>
          </>
        ) : null}

        {job && job.files.length > 0 ? (
          <>
            <SectionLabel title="Changes" note={`+${added} −${removed}`} />
            <Card style={{ paddingHorizontal: space.lg, paddingVertical: space.xs }}>
              {job.files.map((file, index) => (
                <View key={file.path} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, borderTopWidth: index ? 1 : 0, borderTopColor: colors.line }}>
                  <AppText variant="code" style={{ flex: 1, color: colors.tx2 }} numberOfLines={1} ellipsizeMode="head">
                    {file.path}
                  </AppText>
                  <AppText variant="meta" style={{ color: colors.green, fontVariant: ['tabular-nums'] }}>+{file.added}</AppText>
                  <AppText variant="meta" style={{ color: colors.red, fontVariant: ['tabular-nums'] }}>−{file.removed}</AppText>
                </View>
              ))}
            </Card>
          </>
        ) : null}

        {job && job.results.length > 0 ? (
          <View style={{ marginTop: space.lg, gap: space.sm }}>
            {job.results.map((result) => (
              <LinkChip key={result.url} label={resultLabel(result.kind, result.url)} onPress={() => openLink(result.url)} />
            ))}
          </View>
        ) : null}

        {run.jobId ? (
          <>
            <SectionLabel title="Log" note={state === 'running' ? 'Live' : 'View only'} />
            {logsLoading ? (
              <LoadingSkeleton height={120} radius={radius.md} />
            ) : tail ? (
              <CodeView code={tail} />
            ) : (
              <AppText variant="meta">No log yet.</AppText>
            )}
          </>
        ) : null}
      </ScrollView>

      {state === 'running' && run.jobId ? (
        <View style={{ position: 'absolute', left: space.screen, right: space.screen, bottom: Math.max(insets.bottom, space.lg) + space.sm, alignItems: 'center' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Stop this run"
            disabled={stop.isPending}
            onPress={() => {
              haptics.tap();
              confirmStop();
            }}
            style={({ pressed }) => ({
              height: 48,
              paddingHorizontal: 22,
              borderRadius: radius.capsule,
              backgroundColor: colors.accent,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.sm,
              opacity: stop.isPending ? 0.6 : pressed ? 0.85 : 1,
            })}>
            <Icon name="stop" size={14} color={colors.buttonLightText} />
            <AppText variant="itemTitle" style={{ color: colors.buttonLightText }}>{stop.isPending ? 'Stopping…' : 'Stop'}</AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** The time, once a second while `live`, so a running run's duration counts up. */
function useNow(live: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live]);
  return now;
}

function StepMark({ status }: { status: string }) {
  if (status === 'running') return <RunStatusMark state="running" size={18} />;
  if (status === 'done') return <RunStatusMark state="done" size={18} />;
  if (status === 'failed') return <RunStatusMark state="failed" size={18} />;
  if (status === 'needs_approval') return <RunStatusMark state="waiting" size={18} />;
  return <View accessible accessibilityLabel={status === 'skipped' ? 'Skipped' : 'Not started'} style={{ width: 18, height: 18, borderRadius: radius.capsule, borderWidth: 1.5, borderColor: colors.s3 }} />;
}

/** "Pull request #271", "Commit 1a2b3c4", "Branch". */
function resultLabel(kind: string, url: string): string {
  const pr = /\/pull\/(\d+)/.exec(url)?.[1];
  if (kind === 'pr') return pr ? `Pull request #${pr}` : 'Pull request';
  if (kind === 'commit') return `Commit ${/([0-9a-f]{7})[0-9a-f]*$/i.exec(url)?.[1] ?? ''}`.trim();
  return kind === 'branch' ? 'Branch' : url.replace(/^https?:\/\//, '');
}
