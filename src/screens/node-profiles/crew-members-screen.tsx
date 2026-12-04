import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAddCrewNode, useMakeCrewLead, useRemoveCrewMember } from '@/api/node/crews';
import { DEFAULT_CREW_NODES, useNodeDirectory, type NodeInfo, type NodeMember, type NodeRoomInfo } from '@/api/node/nodes';
import { AppText } from '@/components/app-text';
import { GlassButton } from '@/components/glass-button';
import { Icon } from '@/components/icon';
import { colors, radius, space } from '@/theme';
import { ActionMenu } from '@/screens/node-create/action-menu';
import { FaceSlot, LeadBadge } from '@/screens/node-create/ui';

import { confirmAction, showError } from './confirm';
import { useCrewActions } from './crew-actions';
import { findCrew } from './crew-profile-screen';
import { CrewSettingsFields } from './crew-settings-fields';
import { crewNodes, isLeadMember, yourNodesIn } from './crew-view';
import { ProfileError, ProfileGone, ProfileLoading, useHeaderInset } from './profile-ui';

/**
 * Crew members (designs 18, 19, 20): Name and Group answers, the crew's
 * nodes with the lead's crown and a ••• menu (Make lead, Remove), the
 * person's nodes with "✓ In the crew" or "+ Add", then Export as Markdown
 * (share sheet) and Delete crew (asks first). × goes back to the crew chat.
 */
export function CrewMembersScreen({ roomId }: { roomId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const directory = useNodeDirectory();
  const headerInset = useHeaderInset();
  const room = findCrew(directory.data, roomId);
  const mine = Boolean(room && directory.data && room.createdBy === directory.data.me.id);

  return (
    <>
      <Stack.Screen
        options={{
          headerTitle: 'Members',
          headerRight: () => <GlassButton icon="close" label="Close" onPress={() => router.dismissTo({ pathname: '/node/[roomId]', params: { roomId } })} />,
        }}
      />
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: space.sm + headerInset, paddingBottom: insets.bottom + 40 }}
        keyboardShouldPersistTaps="handled"
        bottomOffset={24}>
        {room && directory.data ? (
          <MembersBody room={room} nodes={directory.data.nodes} crewMax={directory.data.limits?.crewNodes ?? DEFAULT_CREW_NODES} mine={mine} />
        ) : directory.isPending ? (
          <ProfileLoading cluster />
        ) : directory.isError ? (
          <ProfileError title="Couldn't load this crew" onRetry={() => void directory.refetch()} />
        ) : (
          <ProfileGone title="This crew is gone" body="It may have been deleted. Your other crews are in Chats." />
        )}
      </KeyboardAwareScrollView>
    </>
  );
}

function MembersBody({ room, nodes, crewMax, mine }: { room: NodeRoomInfo; nodes: NodeInfo[]; crewMax: number; mine: boolean }) {
  const add = useAddCrewNode();
  const removeMember = useRemoveCrewMember();
  const makeLead = useMakeCrewLead();
  const { exportCrew, deleteCrew, exporting, deleting } = useCrewActions(room);
  // Rows whose change is on its way: each shows a spinner and cannot be pressed twice.
  // `mutateAsync` keeps each call's own result even when several run at once.
  const [pending, setPending] = useState<readonly string[]>([]);
  const members = crewNodes(room);
  const full = members.length >= crewMax;

  const run = async (key: string, action: () => Promise<unknown>, failTitle: string) => {
    if (pending.includes(key)) return;
    setPending((current) => [...current, key]);
    try {
      await action();
    } catch (failure) {
      showError(failTitle, failure);
    } finally {
      setPending((current) => current.filter((row) => row !== key));
    }
  };

  const remove = async (member: NodeMember) => {
    const ok = await confirmAction({
      title: `Remove ${member.node.name}?`,
      message: isLeadMember(room, member) ? 'It leaves this crew and stops its work here. Another node becomes the lead. The node itself stays.' : 'It leaves this crew and stops its work here. The node itself stays.',
      action: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    void run(member.node.id, () => removeMember.mutateAsync({ roomId: room.id, memberId: member.id }), `Couldn't remove ${member.node.name}`);
  };

  return (
    <View style={{ gap: 0 }}>
      {mine ? <CrewSettingsFields key={room.id} room={room} /> : null}

      <AppText variant="headline" accessibilityRole="header" style={{ fontWeight: '700', marginTop: 20, marginBottom: 6 }}>
        {`Nodes in this crew (${members.length})`}
      </AppText>
      <AppText variant="meta" style={{ lineHeight: 19, marginBottom: 12 }}>
        The lead takes every message nobody is @mentioned in, plans, and hands out work.
      </AppText>
      <View style={{ gap: 8 }}>
        {members.map((member) => {
          const lead = isLeadMember(room, member);
          const busy = pending.includes(member.node.id);
          return (
            <View key={member.id} style={[card, { minHeight: 64 }]}>
              <FaceSlot look={member.node.avatar} box={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 2 }}>
                  <AppText variant="capsuleTitle" style={{ fontWeight: '700' }}>
                    {member.node.name}
                  </AppText>
                  {lead ? <LeadBadge /> : null}
                </View>
                <AppText variant="meta" numberOfLines={1}>
                  {[`@${member.handle}`, member.node.role].filter(Boolean).join(' · ')}
                </AppText>
              </View>
              {busy ? (
                <ActivityIndicator color={colors.mu} />
              ) : mine ? (
                <ActionMenu
                  label={`Actions for ${member.node.name}`}
                  groups={[
                    {
                      key: 'member',
                      items: [
                        ...(lead
                          ? []
                          : [
                              {
                                key: 'lead',
                                label: 'Make lead',
                                icon: 'crown' as const,
                                onPress: () => void run(member.node.id, () => makeLead.mutateAsync({ roomId: room.id, memberId: member.id }), `Couldn't make ${member.node.name} the lead`),
                              },
                            ]),
                        { key: 'remove', label: 'Remove', icon: 'removePerson' as const, destructive: true, onPress: () => void remove(member) },
                      ],
                    },
                  ]}>
                  <View style={{ width: 44, height: 44, marginRight: -6, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="more" size={20} color={colors.mu} />
                  </View>
                </ActionMenu>
              ) : null}
            </View>
          );
        })}
        {members.length === 0 ? <AppText variant="rowPreview">No nodes yet. Add one of yours below.</AppText> : null}
      </View>

      {mine ? (
        <>
          <AppText variant="headline" accessibilityRole="header" style={{ fontWeight: '700', marginTop: 18, marginBottom: 6 }}>
            Your nodes
          </AppText>
          <AppText variant="meta" style={{ lineHeight: 19, marginBottom: 12 }}>
            {`A crew holds up to ${crewMax} nodes. Make a new node from Create.`}
          </AppText>
          <View style={{ gap: 8 }}>
            {yourNodesIn(room, nodes).map(({ node, memberId }) => {
              const busy = pending.includes(node.id);
              const inCrew = memberId !== null;
              const member = members.find((row) => row.id === memberId);
              return (
                <Pressable
                  key={node.id}
                  accessibilityRole="button"
                  accessibilityLabel={inCrew ? `${node.name}, in the crew` : `Add ${node.name}`}
                  accessibilityHint={inCrew ? 'Removes it from the crew' : undefined}
                  accessibilityState={{ disabled: busy || (!inCrew && full), busy }}
                  disabled={busy || (!inCrew && full)}
                  onPress={() => {
                    if (member) void remove(member);
                    else void run(node.id, () => add.mutateAsync({ roomId: room.id, nodeId: node.id }), `Couldn't add ${node.name}`);
                  }}
                  style={({ pressed }) => [card, { minHeight: 54, paddingVertical: 6, backgroundColor: pressed ? colors.s2 : colors.s1, opacity: !inCrew && full ? 0.5 : 1 }]}>
                  <FaceSlot look={node.avatar} box={36} />
                  <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 }}>
                    <AppText variant="capsuleTitle" style={{ fontWeight: '700' }}>
                      {node.name}
                    </AppText>
                    <AppText variant="code" style={{ color: colors.mu, lineHeight: 18 }}>
                      @{node.slug}
                    </AppText>
                  </View>
                  {busy ? (
                    <ActivityIndicator color={colors.mu} />
                  ) : inCrew ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Icon name="check" size={14} color={colors.green} />
                      <AppText variant="rowPreview" style={{ color: colors.green, fontWeight: '600' }}>
                        In the crew
                      </AppText>
                    </View>
                  ) : (
                    <AppText variant="rowPreview" style={{ color: colors.tx2, fontWeight: '600' }}>
                      + Add
                    </AppText>
                  )}
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
        <FootButton label="Export as Markdown" icon="download" busy={exporting} onPress={exportCrew} />
        {mine ? <FootButton label="Delete crew" icon="trash" danger busy={deleting} onPress={() => void deleteCrew()} /> : null}
      </View>
    </View>
  );
}

function FootButton({ label, icon, danger, busy, onPress }: { label: string; icon: 'download' | 'trash'; danger?: boolean; busy?: boolean; onPress: () => void }) {
  const tint = danger ? colors.red : colors.tx;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: Boolean(busy) }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        height: 48,
        paddingHorizontal: 10,
        borderRadius: radius.md,
        borderCurve: 'continuous',
        borderWidth: 1,
        borderColor: danger ? colors.redLine : colors.line,
        backgroundColor: danger ? colors.redSoft : pressed ? colors.s2 : colors.s1,
        opacity: pressed ? 0.85 : 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
      })}>
      {busy ? <ActivityIndicator color={tint} /> : <Icon name={icon} size={16} color={tint} />}
      <AppText variant="property" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flexShrink: 1, color: tint, fontWeight: '600' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const card = {
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: 12,
  paddingHorizontal: 12,
  paddingVertical: 8,
  borderWidth: 1,
  borderColor: colors.line,
  borderRadius: radius.lg,
  borderCurve: 'continuous' as const,
  backgroundColor: colors.s1,
};
