import { router, Stack } from 'expo-router';
import { Alert, Pressable, RefreshControl, ScrollView, View } from 'react-native';

import { ApiError } from '@/api/client';
import { ROUTINE_LIMIT, useRoutines, useSetRoutineStatus, type Routine } from '@/api/hub/routines';
import { lastRunLine } from '@/api/hub/routines-view';
import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { usePullRefresh } from '@/components/pull-refresh';
import { readableContent } from '@/components/readable-column';
import { SettingSwitch } from '@/screens/settings/rows';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { Card, ScreenTitle, StateBlock } from './ui';
import { openWeb, WEB } from './web';

/**
 * Routines, from design/06-more/03-routines.png: one card per routine with
 * its schedule, an on/off switch, and what its last run did. A card opens the
 * routine. New routines are written on the web (+ opens Routines there): the
 * phone has no design for the editor.
 */
export function RoutinesScreen() {
  const routines = useRoutines();
  const pull = usePullRefresh(() => routines.refetch());
  const list = routines.data?.routines ?? [];

  return (
    <>
      <Stack.Screen options={{ headerRight: () => <GlassButton icon="add" label="New routine on the web" onPress={() => openWeb(WEB.routines)} /> }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={[readableContent, { paddingBottom: 60 }]}
        refreshControl={<RefreshControl {...pull} />}>
        <ScreenTitle title="Routines" />
        <View style={{ paddingHorizontal: space.screen, paddingTop: space.xl, gap: 10 }}>
          {routines.isPending ? (
            [0, 1, 2].map((i) => <LoadingSkeleton key={i} height={112} radius={radius.xl} />)
          ) : routines.isError ? (
            <StateBlock>
              <ErrorState title="Couldn't load routines" onRetry={() => void routines.refetch()} />
            </StateBlock>
          ) : list.length === 0 ? (
            <StateBlock>
              <EmptyState title="No routines yet" body="Routines run an instruction on a schedule. Make one on the web." actionLabel="Open Routines on the web" onAction={() => openWeb(WEB.routines)} />
            </StateBlock>
          ) : (
            <>
              {routines.data && !routines.data.enabled ? (
                <AppText variant="callout" style={{ color: colors.mu, paddingHorizontal: 2 }}>
                  Routines are off for this account, so none of them run. Turn them on in Settings on the web.
                </AppText>
              ) : null}
              {list.map((routine) => (
                <RoutineCard key={routine.id} routine={routine} />
              ))}
              <AppText variant="caption" style={{ color: colors.mu2, textAlign: 'center', marginTop: space.sm }}>
                {list.length} of {ROUTINE_LIMIT} routines
              </AppText>
            </>
          )}
        </View>
      </ScrollView>
    </>
  );
}

function openRoutine(routineId: string) {
  haptics.tap();
  router.push({ pathname: '/more/routines/[routineId]', params: { routineId } });
}

function RoutineCard({ routine }: { routine: Routine }) {
  const setStatus = useSetRoutineStatus();
  const on = routine.status === 'active';
  const line = lastRunLine(routine);

  function toggle(next: boolean) {
    setStatus.mutate(
      { id: routine.id, status: next ? 'active' : 'paused' },
      {
        onError: (error) => {
          haptics.error();
          Alert.alert(next ? "Couldn't turn it on" : "Couldn't pause it", error instanceof ApiError ? error.message : 'Check the connection and try again.');
        },
      },
    );
  }

  return (
    <Card style={{ overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingLeft: space.lg, paddingRight: space.lg, paddingTop: 15 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${routine.title}, ${on ? routine.when : 'Paused'}`}
          accessibilityHint="Opens the routine"
          onPress={() => openRoutine(routine.id)}
          style={{ flex: 1, gap: 2 }}>
          <AppText variant="listTitle" style={{ color: colors.tx }} numberOfLines={1}>
            {routine.title}
          </AppText>
          <AppText variant="meta" style={{ color: colors.mu }} numberOfLines={1}>
            {on ? routine.when : 'Paused'}
          </AppText>
        </Pressable>
        <SettingSwitch label={`${routine.title} on`} value={on} onValueChange={toggle} disabled={setStatus.isPending} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[line.prefix, line.text].filter(Boolean).join(', ')}
        onPress={() => openRoutine(routine.id)}
        style={{ marginHorizontal: space.lg, marginTop: 11, paddingTop: 11, paddingBottom: 15, borderTopWidth: 1, borderTopColor: colors.line }}>
        <AppText variant="small" style={{ color: colors.tx2 }} numberOfLines={1}>
          <AppText variant="small" style={{ color: colors.mu2 }}>{line.text ? `${line.prefix} · ` : line.prefix}</AppText>
          {line.text}
        </AppText>
      </Pressable>
    </Card>
  );
}
