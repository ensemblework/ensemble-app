import { useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { ApiError } from '@/api/client';
import { applyArea, applySummary, useApply, useApplyQueue, type ApplyItem } from '@/api/hub/decisions-apply';
import { applyError } from '@/api/hub/decisions-apply-view';
import { useRoutine, useRunRoutine, useSetRoutineStatus } from '@/api/hub/routines';
import { nextRunLine, ranAtLabel } from '@/api/hub/routines-view';
import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { usePullRefresh } from '@/components/pull-refresh';
import { readableContent } from '@/components/readable-column';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { Card, PillButton, SectionLabel } from './ui';
import { openWeb, WEB } from './web';

/** An action failed: a short error buzz, then why. */
function alertFailure(title: string, body: string) {
  haptics.error();
  Alert.alert(title, body);
}

function message(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Check the connection and try again.';
}

/**
 * One routine, from design/06-more/04-routine-detail.png: schedule and state,
 * Run now, Edit (on the web), pause or resume, the instruction, the writes
 * its conversation holds for Apply, and the latest result.
 */
export function RoutineScreen() {
  const { routineId } = useLocalSearchParams<{ routineId: string }>();
  const { routine, isPending, isError, refetch } = useRoutine(routineId ?? '');
  const queue = useApplyQueue();
  const held = (queue.data ?? []).filter((item) => item.routineId === routine?.id);
  const run = useRunRoutine();
  const setStatus = useSetRoutineStatus();
  const pull = usePullRefresh(() => refetch());

  if (isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: space.screen, paddingTop: 120, gap: space.md }}>
        <LoadingSkeleton height={34} width="70%" />
        <LoadingSkeleton height={44} radius={radius.capsule} />
        <LoadingSkeleton height={96} radius={radius.xl} />
      </View>
    );
  }
  if (isError || !routine) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: 120 }}>
        <ErrorState title={isError ? "Couldn't load this routine" : 'Routine not found'} body={isError ? undefined : 'It may have been deleted on the web.'} onRetry={() => void refetch()} />
      </View>
    );
  }

  const on = routine.status === 'active';
  const running = routine.lastStatus === 'running' || run.isPending;

  return (
    <>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={[readableContent, { paddingHorizontal: space.screen, paddingBottom: 80 }]}
        refreshControl={<RefreshControl {...pull} />}>
        <AppText variant="largeTitle" accessibilityRole="header">
          {routine.title}
        </AppText>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xl }}>
          <Pill>
            <Icon name="clock" size={15} color={colors.tx2} />
            <AppText variant="filterLabel" style={{ color: colors.tx2 }}>{routine.when}</AppText>
          </Pill>
          <Pill>
            <View style={{ width: 8, height: 8, borderRadius: radius.capsule, backgroundColor: on ? colors.green : colors.mu2 }} />
            <AppText variant="filterLabel" style={{ color: on ? colors.green : colors.mu }}>{on ? 'On' : 'Paused'}</AppText>
          </Pill>
        </View>
        <AppText variant="small" style={{ color: colors.mu, marginTop: 10, marginHorizontal: 2 }}>{running ? 'Running now' : nextRunLine(routine)}</AppText>

        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
          <PillButton
            label={running ? 'Running' : 'Run now'}
            icon="run"
            tone="light"
            busy={run.isPending}
            disabled={running}
            style={{ flex: 1 }}
            onPress={() => run.mutate({ id: routine.id }, { onSuccess: () => haptics.success(), onError: (error) => alertFailure("Couldn't run it", message(error)) })}
          />
          <PillButton label="Edit" accessibilityLabel="Edit on the web" style={{ flex: 1 }} onPress={() => openWeb(WEB.routine(routine.id))} />
          <PillButton
            label=""
            icon={on ? 'pause' : 'run'}
            accessibilityLabel={on ? 'Pause routine' : 'Turn routine on'}
            busy={setStatus.isPending}
            style={{ width: 44, paddingHorizontal: 0 }}
            onPress={() =>
              setStatus.mutate(
                { id: routine.id, status: on ? 'paused' : 'active' },
                { onError: (error) => alertFailure(on ? "Couldn't pause it" : "Couldn't turn it on", message(error)) },
              )
            }
          />
        </View>

        <SectionLabel title="Instruction" />
        <Card style={{ paddingHorizontal: space.lg, paddingVertical: 14 }}>
          <AppText variant="cardBody" style={{ color: colors.tx2 }} selectable>
            {routine.instruction}
          </AppText>
        </Card>

        {held.length > 0 ? (
          <>
            <SectionLabel title="Waiting for Apply" tone="amber" />
            <View style={{ gap: 10 }}>
              {held.map((item) => (
                <HeldRow key={item.id} item={item} />
              ))}
            </View>
          </>
        ) : null}

        <SectionLabel title="Latest result" note={routine.lastRunAt ? ranAtLabel(routine.lastRunAt) : undefined} />
        <Card style={{ paddingHorizontal: space.lg, paddingVertical: 14 }}>
          <AppText variant="cardBody" style={{ color: routine.lastSummary ? colors.tx2 : colors.mu }} selectable>
            {routine.lastStatus === 'failed' ? `The last run failed. ${routine.lastSummary ?? ''}`.trim() : (routine.lastSummary ?? 'It has not run yet.')}
          </AppText>
        </Card>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open conversation on the web"
          onPress={() => openWeb(WEB.routine(routine.id))}
          style={({ pressed }) => ({ marginTop: 10, opacity: pressed ? 0.8 : 1 })}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingVertical: 14, gap: space.md }}>
            <AppText variant="itemTitle" style={{ flex: 1, color: colors.tx }}>Open conversation</AppText>
            <Icon name="openExternal" size={16} color={colors.mu2} />
          </Card>
        </Pressable>
      </ScrollView>
    </>
  );
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <View style={{ height: 32, paddingHorizontal: 13, borderRadius: radius.md, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {children}
    </View>
  );
}

/** One run's held writes, applied together (the same item Needs me shows). */
function HeldRow({ item }: { item: ApplyItem }) {
  const apply = useApply();
  const title = applySummary(item);
  const area = applyArea(item);
  const failed = applyError(item);
  return (
    <Card tone="amber" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 14 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="itemTitle" numberOfLines={2}>
          {title}
        </AppText>
        {area ? (
          <AppText variant="meta" numberOfLines={1}>
            {area}
          </AppText>
        ) : null}
        {failed ? (
          <AppText variant="meta" style={{ color: colors.red }} numberOfLines={2}>
            {failed}
          </AppText>
        ) : null}
      </View>
      <PillButton
        label="Apply"
        tone="light"
        size="sm"
        busy={apply.isPending}
        accessibilityLabel={`Apply: ${title}`}
        onPress={() => apply.mutate(item, { onSuccess: () => haptics.success(), onError: (error) => alertFailure("Couldn't apply it", error.message) })}
      />
    </Card>
  );
}
