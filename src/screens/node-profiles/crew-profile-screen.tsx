import { useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { useNodeBootstrap } from '@/api/node/bootstrap';
import { useUpdateCrew } from '@/api/node/crews';
import { useNodeDirectory, useNodeRoutines, type GroupMode, type NodeDirectory } from '@/api/node/nodes';
import { MemberCluster } from '@/components/member-cluster';
import { readableContent } from '@/components/readable-column';
import { colors, space } from '@/theme';
import { ActionMenu } from '@/screens/node-create/action-menu';
import { FormError } from '@/screens/node-create/ui';

import { useCrewActions } from './crew-actions';
import { crewNodes, crewSubtitle } from './crew-view';
import { countLabel, nodeCount } from './node-settings-view';
import { GroupNote, ProfileError, ProfileGone, ProfileHeader, ProfileLoading, ProfileRow, RowGroup, useHeaderInset } from './profile-ui';

/** A crew in the bootstrap, when this id is one. */
export function findCrew(directory: NodeDirectory | undefined, roomId: string) {
  return directory?.rooms.find((room) => room.id === roomId && room.kind === 'crew');
}

export const GROUP_MODE_LABEL: Record<GroupMode, string> = { coordinated: 'Coordinated', independent: 'Independent' };

/**
 * Crew profile: the crew's settings, the same rows in the same order as
 * Ensemble Node on the web. Name (opens Edit crew), Members (its nodes, the
 * lead first), Group answers (Coordinated or Independent; a menu that saves at
 * once), Routines and Pinned messages, then Export chat and Delete crew. Only
 * the person who made the crew changes its name, how it answers, or deletes it.
 */
export function CrewProfileScreen({ roomId }: { roomId: string }) {
  const router = useRouter();
  const directory = useNodeDirectory();
  const headerInset = useHeaderInset();
  const routines = useNodeRoutines();
  const chats = useNodeBootstrap();
  const answers = useUpdateCrew();
  const room = findCrew(directory.data, roomId);
  const mine = Boolean(room && directory.data && room.createdBy === directory.data.me.id);
  const { exportCrew, deleteCrew, exporting, deleting } = useCrewActions(room);
  const nodes = room ? crewNodes(room) : [];
  const pinned = chats.data?.rooms.find((row) => row.id === roomId)?.pinned.length;
  const mode: GroupMode = room?.mode ?? 'coordinated';
  const params = { roomId };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={[readableContent, { paddingHorizontal: space.screen, paddingTop: 20 + headerInset, paddingBottom: 120 }]}>
      {room ? (
        <View style={{ gap: 28 }}>
          <ProfileHeader
            art={<MemberCluster members={nodes.map((member) => ({ id: member.id, appearance: member.node.avatar, name: member.node.name }))} size={120} faceSize={68} label={`${room.title ?? 'Crew'}, ${nodes.length} nodes`} />}
            name={room.title ?? 'Crew'}
            subtitle={crewSubtitle(room)}
            editLabel={`Edit ${room.title ?? 'crew'}`}
          />
          <View style={{ gap: 16 }}>
            <View>
              <RowGroup>
                <ProfileRow
                  first
                  icon="pencil"
                  label="Name"
                  value={room.title ?? 'Crew'}
                  onPress={mine ? () => router.push({ pathname: '/node/crew/[roomId]/edit', params }) : undefined}
                  accessibilityHint="Opens Edit crew"
                />
                <ProfileRow icon="group" label="Members" value={nodeCount(nodes.length)} onPress={() => router.push({ pathname: '/node/crew/[roomId]/members', params })} />
                {mine ? (
                  <ActionMenu
                    stretch
                    label={`Group answers, ${GROUP_MODE_LABEL[mode]}`}
                    groups={[
                      {
                        key: 'mode',
                        title: 'When a message names several nodes.',
                        items: (['coordinated', 'independent'] as const).map((value) => ({
                          key: value,
                          label: GROUP_MODE_LABEL[value],
                          checked: value === mode,
                          onPress: () => {
                            if (value !== mode && !answers.isPending) answers.mutate({ roomId, changes: { mode: value } });
                          },
                        })),
                      },
                    ]}>
                    <ProfileRow icon="reply" label="Group answers" value={GROUP_MODE_LABEL[mode]} busy={answers.isPending} chevron />
                  </ActionMenu>
                ) : (
                  <ProfileRow icon="reply" label="Group answers" value={GROUP_MODE_LABEL[mode]} />
                )}
                <ProfileRow
                  icon="routine"
                  label="Routines"
                  value={countLabel(routines.data?.filter((row) => row.roomId === roomId).length)}
                  onPress={() => router.push({ pathname: '/node/crew/[roomId]/routines', params })}
                />
                <ProfileRow icon="pin" label="Pinned messages" value={countLabel(pinned)} onPress={() => router.push({ pathname: '/node/crew/[roomId]/pinned', params })} />
              </RowGroup>
              <FormError text={answers.error ? `Couldn't change how the crew answers: ${answers.error.message}` : null} />
            </View>
            <RowGroup>
              <ProfileRow first icon="download" label="Export chat" busy={exporting} onPress={exportCrew} accessibilityHint="Saves the chat as Markdown through the share sheet" />
            </RowGroup>
            {mine ? (
              <RowGroup>
                <ProfileRow first icon="trash" label="Delete crew" tone="danger" busy={deleting} onPress={() => void deleteCrew()} accessibilityHint="Asks first" />
              </RowGroup>
            ) : (
              <GroupNote>Only the person who made this crew changes its name and how it answers, or deletes it.</GroupNote>
            )}
          </View>
        </View>
      ) : directory.isPending ? (
        <ProfileLoading cluster />
      ) : directory.isError ? (
        <ProfileError title="Couldn't load this crew" onRetry={() => void directory.refetch()} />
      ) : (
        <ProfileGone title="This crew is gone" body="It may have been deleted. Your other crews are in Chats." />
      )}
    </ScrollView>
  );
}
