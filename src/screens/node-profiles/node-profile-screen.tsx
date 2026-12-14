import { Stack, useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { useNodeBootstrap } from '@/api/node/bootstrap';
import { AgentGlyph, modelEngine } from '@/components/agent-logo';
import { thinkingOf, useDeleteNode, useNodeDirectory, useNodeRoutines, useUpdateNode, type ThinkingLevel } from '@/api/node/nodes';
import { colors, space } from '@/theme';
import { ActionMenu } from '@/screens/node-create/action-menu';
import { modelMenuGroups, useModelChoices } from '@/screens/node-create/model-field';
import { defaultOption, modelValue } from '@/screens/node-create/models';
import { FaceSlot, FormError } from '@/screens/node-create/ui';

import { confirmAction, showError } from './confirm';
import { firstLine, nodeRoutineCount } from './crew-view';
import { PinnedRow } from './pinned-row';
import { directChatOf } from './pins';
import { MoreButtonFace, ProfileError, ProfileGone, ProfileHeader, ProfileLoading, ProfileRow, RowGroup, useHeaderInset } from './profile-ui';
import { readableContent } from '@/components/readable-column';

/** The thinking levels as Ensemble Node's web settings name them. */
const THINKING: { level: ThinkingLevel; label: string; value: string }[] = [
  { level: 'low', label: 'Low · fast', value: 'Low' },
  { level: 'medium', label: 'Medium', value: 'Medium' },
  { level: 'high', label: 'High', value: 'High' },
];

/**
 * Node profile (design/04-node/14-node-profile.png): large face, name,
 * @handle · role, Edit, then the rows the server really has for a node.
 * - Routines: how many routines run as this node (`GET /api/node/routines`).
 *   A count only: the app has no Node routines screen.
 * - Instructions: its charter's first line; opens Edit.
 * - Model: the model it uses; a menu to change it.
 * - Thinking: low, medium or high (`effort`); a menu to change it. Low is
 *   the server's default and answers fastest.
 * - Pinned messages in its direct chat, when there are any.
 * The mockup's Library row is left out: Node has no library on the server.
 * ••• deletes the node.
 */
export function NodeProfileScreen({ nodeId }: { nodeId: string }) {
  const router = useRouter();
  const directory = useNodeDirectory();
  const headerInset = useHeaderInset();
  const routines = useNodeRoutines();
  const models = useModelChoices();
  // One mutation per row, so only the row being saved shows it is busy.
  const update = useUpdateNode();
  const updateThinking = useUpdateNode();
  const remove = useDeleteNode();
  const node = directory.data?.nodes.find((row) => row.id === nodeId);
  // Its direct chat, from the chats' bootstrap: the rooms the Chats list shows.
  const chats = useNodeBootstrap();
  const chatId = directChatOf(chats.data?.rooms, nodeId);
  const thinking = node ? thinkingOf(node) : 'low';
  const thinkingValue = THINKING.find((row) => row.level === thinking)!.value;

  const edit = (focus?: 'instructions') =>
    router.push({ pathname: '/node/node-profile/[nodeId]/edit', params: focus ? { nodeId, focus } : { nodeId } });

  const deleteNode = async () => {
    if (!node) return;
    const ok = await confirmAction({
      title: `Delete ${node.name}?`,
      message: 'Its direct chat goes with it, and crews it is in lose it. This cannot be undone.',
      action: 'Delete node',
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(node.id, {
      onSuccess: () => router.dismissAll(),
      onError: (failure) => showError(`Couldn't delete ${node.name}`, failure),
    });
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: node
            ? () => (
                <ActionMenu label={`More for ${node.name}`} groups={[{ key: 'node', items: [{ key: 'delete', label: 'Delete node', icon: 'trash', destructive: true, onPress: () => void deleteNode() }] }]}>
                  <MoreButtonFace />
                </ActionMenu>
              )
            : undefined,
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={[readableContent, { paddingHorizontal: space.screen, paddingTop: space.sm + headerInset, paddingBottom: 120 }]}>
        {node ? (
          <View style={{ gap: 28 }}>
            <ProfileHeader
              art={<FaceSlot look={node.avatar} box={104} label={`${node.name}'s face`} />}
              name={node.name}
              subtitle={[`@${node.slug}`, node.role].filter(Boolean).join(' · ')}
              onEdit={() => edit()}
              editLabel={`Edit ${node.name}`}
            />
            <View style={{ gap: 12 }}>
              <RowGroup>
                <ProfileRow first icon="routine" label="Routines" value={routines.isError ? undefined : routines.data ? String(nodeRoutineCount(routines.data, node.id)) : undefined} busy={routines.isPending} />
                <ProfileRow icon="document" label="Instructions" value={firstLine(node.charter) || 'None yet'} onPress={() => edit('instructions')} accessibilityHint="Opens Edit" />
                <ActionMenu
                  stretch
                  label={`Model, ${modelValue(models, { provider: node.provider ?? null, model: node.model ?? null })}`}
                  groups={modelMenuGroups(models, { provider: node.provider ?? null, model: node.model ?? null }, (pick) => update.mutate({ id: node.id, changes: pick }))}>
                  <ProfileRow icon="ensemble" leading={<AgentGlyph engine={modelEngine(node.model ?? defaultOption(models)?.model, node.model ? node.provider : defaultOption(models)?.provider)} size={18} color={colors.mu} />} label="Model" value={modelValue(models, { provider: node.provider ?? null, model: node.model ?? null })} busy={update.isPending} chevron />
                </ActionMenu>
                <ActionMenu
                  stretch
                  label={`Thinking, ${thinkingValue}`}
                  groups={[
                    {
                      key: 'thinking',
                      title: 'Low answers fastest and is enough for most of what a node does.',
                      items: THINKING.map((row) => ({
                        key: row.level,
                        label: row.label,
                        checked: row.level === thinking,
                        onPress: () => {
                          if (row.level !== thinking) updateThinking.mutate({ id: node.id, changes: { effort: row.level } });
                        },
                      })),
                    },
                  ]}>
                  <ProfileRow icon="thinking" label="Thinking" value={thinkingValue} busy={updateThinking.isPending} chevron />
                </ActionMenu>
              </RowGroup>
              <FormError text={update.error ? update.error.message : updateThinking.error ? updateThinking.error.message : null} />
            </View>
            <PinnedRow roomId={chatId} />
          </View>
        ) : directory.isPending ? (
          <ProfileLoading />
        ) : directory.isError ? (
          <ProfileError title="Couldn't load this node" onRetry={() => void directory.refetch()} />
        ) : (
          <ProfileGone title="This node is gone" body="It may have been deleted. Your other nodes are in Chats." />
        )}
      </ScrollView>
    </>
  );
}
