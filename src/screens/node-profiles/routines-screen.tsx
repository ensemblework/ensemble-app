import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, View } from 'react-native';

import { useNodeDirectory, useNodeRoutines, useRoutineActions, type NodeRoutine } from '@/api/node/nodes';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { ActionMenu } from '@/screens/node-create/action-menu';
import { SettingSwitch } from '@/screens/settings/rows';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { confirmAction, showError } from './confirm';
import { crewNodes, isLeadMember } from './crew-view';
import { GroupNote, ProfileError, ProfilePage, ProfileRow, RowGroup } from './profile-ui';
import { untilLabel } from './routine-schedule';

/**
 * Routines, from a node's or a crew's profile: the work it does on its own,
 * as the web lists it. Each routine says when it runs and when it runs next;
 * its switch turns it on or off, and ••• runs it now or deletes it. New
 * routine opens a sheet that makes one on a schedule. A node's list is its
 * routines; a crew's is the routines that report in the crew's chat.
 */
export function RoutinesScreen({ nodeId, roomId }: { nodeId?: string; roomId?: string }) {
  const router = useRouter();
  const directory = useNodeDirectory();
  const routines = useNodeRoutines();
  const node = nodeId ? directory.data?.nodes.find((row) => row.id === nodeId) : undefined;
  const crew = roomId ? directory.data?.rooms.find((row) => row.id === roomId && row.kind === 'crew') : undefined;
  const lead = crew ? crewNodes(crew).find((member) => isLeadMember(crew, member)) ?? crewNodes(crew)[0] : undefined;
  const mine = (routines.data ?? []).filter((row) => (crew ? row.roomId === crew.id : row.nodeId === nodeId));
  const name = node?.name ?? crew?.title ?? 'This node';
  const canAdd = Boolean(node || lead);

  const addNew = () => {
    if (crew) router.push({ pathname: '/node/crew/[roomId]/new-routine', params: { roomId: crew.id } });
    else if (nodeId) router.push({ pathname: '/node/node-profile/[nodeId]/new-routine', params: { nodeId } });
  };

  return (
    <ProfilePage title="Routines" refreshControl={<RefreshControl refreshing={routines.isRefetching} onRefresh={() => void routines.refetch()} tintColor={colors.mu} />}>
      <AppText variant="note" style={{ marginHorizontal: 4, marginTop: space.xs, marginBottom: space.lg }}>
        {crew ? `Work the crew does on its own and reports here: on a schedule, when something changes in Ensemble, or when a webhook calls.` : `Work ${name} does on its own: on a schedule, when something changes in Ensemble, or when a webhook calls.`}
      </AppText>
      {routines.isPending ? (
        <LoadingSkeleton height={130} radius={radius.xl} />
      ) : routines.isError ? (
        <ProfileError title="Couldn't load the routines" onRetry={() => void routines.refetch()} />
      ) : (
        <View style={{ gap: 16 }}>
          {mine.length ? (
            <RowGroup>
              {mine.map((routine, index) => (
                <RoutineRow key={routine.id} routine={routine} first={index === 0} />
              ))}
            </RowGroup>
          ) : (
            <AppText variant="callout" style={{ color: colors.mu, marginHorizontal: 4 }}>
              None yet.
            </AppText>
          )}
          {canAdd ? (
            <View>
              <RowGroup>
                <ProfileRow first icon="add" label="New routine" onPress={addNew} accessibilityHint="Makes a routine that runs on a schedule" />
              </RowGroup>
              {crew && lead ? <GroupNote>{`${lead.node.name}, the crew's lead, runs a new one.`}</GroupNote> : null}
            </View>
          ) : null}
        </View>
      )}
    </ProfilePage>
  );
}

function RoutineRow({ routine, first }: { routine: NodeRoutine; first: boolean }) {
  const { setStatus, runNow, remove } = useRoutineActions();
  const [busy, setBusy] = useState<'run' | 'delete' | null>(null);
  const [started, setStarted] = useState(false);
  const on = routine.status === 'active';
  const title = routine.title?.trim() || 'Routine';
  const next = on ? untilLabel(routine.nextRunAt) : null;
  const line = started ? 'Started. It reports in the chat.' : [routine.when, on ? (next ? `Next run ${next}` : null) : 'Paused: it runs only when you run it'].filter(Boolean).join(' · ');

  const act = async (kind: 'run' | 'delete', work: () => Promise<unknown>, failTitle: string) => {
    setBusy(kind);
    try {
      await work();
      if (kind === 'run') {
        haptics.success();
        setStarted(true);
      }
    } catch (failure) {
      showError(failTitle, failure);
    } finally {
      setBusy(null);
    }
  };

  const deleteIt = async () => {
    const ok = await confirmAction({ title: `Delete “${title}”?`, message: 'It stops running. What its runs did stays.', action: 'Delete', destructive: true });
    if (ok) void act('delete', () => remove.mutateAsync(routine.id), `Couldn't delete “${title}”`);
  };

  return (
    <View>
      {first ? null : <View style={{ height: 1, marginLeft: space.lg, backgroundColor: colors.line }} />}
      <View style={{ minHeight: 64, paddingLeft: space.lg, paddingRight: space.xs, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, gap: 3 }} accessible accessibilityLabel={`${title}. ${line}`}>
          <AppText variant="body" numberOfLines={2}>
            {title}
          </AppText>
          {line ? (
            <AppText variant="caption" style={{ lineHeight: 17 }}>
              {line}
            </AppText>
          ) : null}
        </View>
        <SettingSwitch
          label={title}
          value={on}
          onValueChange={(next) =>
            setStatus.mutate({ id: routine.id, status: next ? 'active' : 'paused' }, { onError: (failure) => showError(next ? `Couldn't turn on “${title}”` : `Couldn't turn off “${title}”`, failure) })
          }
        />
        {busy ? (
          <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={colors.mu} />
          </View>
        ) : (
          <ActionMenu
            label={`More for ${title}`}
            groups={[
              {
                key: 'routine',
                items: [
                  { key: 'run', label: 'Run now', icon: 'run', onPress: () => void act('run', () => runNow.mutateAsync(routine.id), `Couldn't run “${title}”`) },
                  { key: 'delete', label: 'Delete', icon: 'trash', destructive: true, onPress: () => void deleteIt() },
                ],
              },
            ]}>
            <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="more" size={20} color={colors.mu} />
            </View>
          </ActionMenu>
        )}
      </View>
    </View>
  );
}
