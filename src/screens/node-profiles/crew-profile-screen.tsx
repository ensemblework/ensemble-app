import { Stack, useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { useNodeDirectory, useNodeRoutines, type NodeDirectory } from '@/api/node/nodes';
import { MemberCluster } from '@/components/member-cluster';
import { readableContent } from '@/components/readable-column';
import { colors, space } from '@/theme';
import { ActionMenu, type MenuItem } from '@/screens/node-create/action-menu';

import { useCrewActions } from './crew-actions';
import { PinnedRow } from './pinned-row';
import { crewNodes, crewRoutinesOn, crewSubtitle } from './crew-view';
import { MoreButtonFace, ProfileError, ProfileGone, ProfileHeader, ProfileLoading, ProfileRow, RowGroup, useHeaderInset } from './profile-ui';

/** A crew in the bootstrap, when this id is one. */
export function findCrew(directory: NodeDirectory | undefined, roomId: string) {
  return directory?.rooms.find((room) => room.id === roomId && room.kind === 'crew');
}

/**
 * Crew profile (design/04-node/16-crew-profile.png): the member cluster,
 * name, "5 nodes · TechLead leads", Edit, then Routines (how many of the
 * crew's routines are on; a count only, as the app has no Node routines
 * screen) and Members, then the chat's pinned messages when there are any.
 * The mockup's Library row is left out: Node has no library on the server.
 * ••• exports or deletes the crew.
 */
export function CrewProfileScreen({ roomId }: { roomId: string }) {
  const router = useRouter();
  const directory = useNodeDirectory();
  const headerInset = useHeaderInset();
  const routines = useNodeRoutines();
  const room = findCrew(directory.data, roomId);
  const mine = Boolean(room && directory.data && room.createdBy === directory.data.me.id);
  const { exportCrew, deleteCrew } = useCrewActions(room);
  const nodes = room ? crewNodes(room) : [];

  const menu: MenuItem[] = [
    { key: 'export', label: 'Export as Markdown', icon: 'download', onPress: exportCrew },
    ...(mine ? [{ key: 'delete', label: 'Delete crew', icon: 'trash' as const, destructive: true, onPress: () => void deleteCrew() }] : []),
  ];

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: room
            ? () => (
                <ActionMenu label={`More for ${room.title ?? 'this crew'}`} groups={[{ key: 'crew', items: menu }]}>
                  <MoreButtonFace />
                </ActionMenu>
              )
            : undefined,
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={[readableContent, { paddingHorizontal: space.screen, paddingTop: 20 + headerInset, paddingBottom: 120 }]}>
        {room ? (
          <View style={{ gap: 32 }}>
            <ProfileHeader
              art={<MemberCluster members={nodes.map((member) => ({ id: member.id, appearance: member.node.avatar, name: member.node.name }))} size={120} faceSize={68} label={`${room.title ?? 'Crew'}, ${nodes.length} nodes`} />}
              name={room.title ?? 'Crew'}
              subtitle={crewSubtitle(room)}
              onEdit={mine ? () => router.push({ pathname: '/node/crew/[roomId]/edit', params: { roomId } }) : undefined}
              editLabel={`Edit ${room.title ?? 'crew'}`}
            />
            <RowGroup>
              <ProfileRow first icon="routine" label="Routines" value={routines.isError ? undefined : routines.data ? `${crewRoutinesOn(routines.data, room.id)} on` : undefined} busy={routines.isPending} />
              <ProfileRow icon="group" label="Members" value={String(nodes.length)} onPress={() => router.push({ pathname: '/node/crew/[roomId]/members', params: { roomId } })} />
            </RowGroup>
            <PinnedRow roomId={room.id} />
          </View>
        ) : directory.isPending ? (
          <ProfileLoading cluster />
        ) : directory.isError ? (
          <ProfileError title="Couldn't load this crew" onRetry={() => void directory.refetch()} />
        ) : (
          <ProfileGone title="This crew is gone" body="It may have been deleted. Your other crews are in Chats." />
        )}
      </ScrollView>
    </>
  );
}
