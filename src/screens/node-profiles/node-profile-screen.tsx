import { useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { useNodeBootstrap } from '@/api/node/bootstrap';
import { useNodeCaptures } from '@/api/node/captures';
import { useExportCrew } from '@/api/node/crews';
import { memoryGroups, useNodeMemories } from '@/api/node/memory';
import { thinkingOf, useDeleteNode, useNodeDirectory, useNodeRoutines, useUpdateNode, type NodeInfo, type ThinkingLevel } from '@/api/node/nodes';
import { permissionModeTitle, useNodePermissionMode } from '@/api/node/permission-mode';
import { AgentGlyph, modelEngine } from '@/components/agent-logo';
import { readableContent } from '@/components/readable-column';
import { colors, space } from '@/theme';
import { ActionMenu } from '@/screens/node-create/action-menu';
import { useModelChoices } from '@/screens/node-create/model-field';
import { defaultOption, modelRowValue } from '@/screens/node-create/models';
import { FaceSlot, FormError } from '@/screens/node-create/ui';

import { confirmAction, showError } from './confirm';
import { firstLine, nodeRoutineCount } from './crew-view';
import { directChatOf } from './pins';
import { GroupNote, ProfileError, ProfileGone, ProfileHeader, ProfileLoading, ProfileRow, RowGroup, useHeaderInset } from './profile-ui';

/** The thinking levels as Ensemble Node's web settings name them. */
export const THINKING: { level: ThinkingLevel; label: string; value: string }[] = [
  { level: 'low', label: 'Low · fast', value: 'Low · fast' },
  { level: 'medium', label: 'Medium', value: 'Medium' },
  { level: 'high', label: 'High', value: 'High' },
];

/** A count for a row, or nothing while it loads or when it failed (the row still opens). */
const countOf = (rows: readonly unknown[] | undefined) => (rows ? String(rows.length) : undefined);

/**
 * Node profile: the node's settings, the same nine rows in the same order,
 * labels and icons as Ensemble Node on the web, so both read alike.
 * Profile and Instructions open Edit; Model, Permissions, Routines, Captures,
 * Memory and Pinned messages open their own page; Thinking is a menu that
 * saves at once. Then Pause or Resume, Export chat and Delete node.
 * The rows sit in three groups (who it is, how it works, what it keeps), in order.
 */
export function NodeProfileScreen({ nodeId }: { nodeId: string }) {
  const directory = useNodeDirectory();
  const headerInset = useHeaderInset();
  const node = directory.data?.nodes.find((row) => row.id === nodeId);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={[readableContent, { paddingHorizontal: space.screen, paddingTop: space.sm + headerInset, paddingBottom: 120 }]}>
      {node ? (
        <NodeSettings node={node} />
      ) : directory.isPending ? (
        <ProfileLoading />
      ) : directory.isError ? (
        <ProfileError title="Couldn't load this node" onRetry={() => void directory.refetch()} />
      ) : (
        <ProfileGone title="This node is gone" body="It may have been deleted. Your other nodes are in Chats." />
      )}
    </ScrollView>
  );
}

function NodeSettings({ node }: { node: NodeInfo }) {
  const router = useRouter();
  const routines = useNodeRoutines();
  const models = useModelChoices();
  const memories = useNodeMemories(node.id);
  const captures = useNodeCaptures(node.id);
  const mode = useNodePermissionMode(node);
  // One mutation per row, so only the row being saved shows it is busy.
  const thinking = useUpdateNode({ optimistic: true });
  const pause = useUpdateNode();
  const remove = useDeleteNode();
  const exporter = useExportCrew();
  // Its direct chat, from the chats' bootstrap: pinned messages and Export chat.
  const chats = useNodeBootstrap();
  const chatId = directChatOf(chats.data?.rooms, node.id);
  const pinned = chats.data?.rooms.find((room) => room.id === chatId)?.pinned.length;
  const level = thinkingOf(node);
  const thinkingValue = THINKING.find((row) => row.level === level)!.value;
  const paused = node.status === 'paused';
  const pick = { provider: node.provider ?? null, model: node.model ?? null };
  const params = { nodeId: node.id };

  const edit = (focus?: 'instructions') => router.push({ pathname: '/node/node-profile/[nodeId]/edit', params: focus ? { ...params, focus } : params });

  const togglePause = () =>
    pause.mutate(
      { id: node.id, changes: { status: paused ? 'active' : 'paused' } },
      { onError: (failure) => showError(paused ? `Couldn't resume ${node.name}` : `Couldn't pause ${node.name}`, failure) },
    );

  const exportChat = () => {
    if (!chatId) return showError("Couldn't export", new Error(`${node.name} has no chat to export yet.`));
    exporter.mutate({ roomId: chatId, title: node.name }, { onError: (failure) => showError("Couldn't export", failure) });
  };

  const deleteNode = async () => {
    const ok = await confirmAction({
      title: `Delete ${node.name}?`,
      message: 'Its direct chat and memory go with it, and crews it is in lose it. This cannot be undone.',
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
    <View style={{ gap: 28 }}>
      <ProfileHeader
        art={<FaceSlot look={node.avatar} box={104} label={`${node.name}'s face`} />}
        name={node.name}
        subtitle={[`@${node.slug}`, node.role, paused ? 'Paused' : null].filter(Boolean).join(' · ')}
        editLabel={`Edit ${node.name}`}
      />
      <View style={{ gap: 16 }}>
        <RowGroup>
          <ProfileRow first icon="person" label="Profile" value={[`@${node.slug}`, node.role].filter(Boolean).join(' · ')} onPress={() => edit()} accessibilityHint="Name, handle, role and look" />
          <ProfileRow icon="document" label="Instructions" value={firstLine(node.charter) || 'None yet'} onPress={() => edit('instructions')} accessibilityHint="Opens Edit" />
        </RowGroup>
        <View>
          <RowGroup>
            <ProfileRow
              first
              leading={<AgentGlyph engine={modelEngine(node.model ?? defaultOption(models)?.model, node.model ? node.provider : defaultOption(models)?.provider)} size={18} color={colors.mu} />}
              label="Model"
              value={modelRowValue(models, pick)}
              onPress={() => router.push({ pathname: '/node/node-profile/[nodeId]/model', params })}
            />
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
                    checked: row.level === level,
                    onPress: () => {
                      if (row.level !== level) thinking.mutate({ id: node.id, changes: { effort: row.level } });
                    },
                  })),
                },
              ]}>
              <ProfileRow icon="thinking" label="Thinking" value={thinkingValue} busy={thinking.isPending} chevron />
            </ActionMenu>
            <ProfileRow icon="ask" label="Permissions" value={permissionModeTitle(mode)} onPress={() => router.push({ pathname: '/node/node-profile/[nodeId]/permissions', params })} />
          </RowGroup>
          <FormError text={thinking.error ? `Couldn't change thinking: ${thinking.error.message}` : null} />
        </View>
        <RowGroup>
          <ProfileRow
            first
            icon="routine"
            label="Routines"
            value={routines.data ? String(nodeRoutineCount(routines.data, node.id)) : undefined}
            onPress={() => router.push({ pathname: '/node/node-profile/[nodeId]/routines', params })}
          />
          <ProfileRow icon="photo" label="Captures" value={countOf(captures.data)} onPress={() => router.push({ pathname: '/node/node-profile/[nodeId]/captures', params })} />
          <ProfileRow icon="memory" label="Memory" value={countOf(memories.data ? memoryGroups(memories.data).live : undefined)} onPress={() => router.push({ pathname: '/node/node-profile/[nodeId]/memory', params })} />
          <ProfileRow icon="pin" label="Pinned messages" value={pinned === undefined ? undefined : String(pinned)} onPress={() => router.push({ pathname: '/node/node-profile/[nodeId]/pinned', params })} />
        </RowGroup>
        <View>
          <RowGroup>
            <ProfileRow first icon={paused ? 'run' : 'pause'} label={paused ? 'Resume' : 'Pause'} busy={pause.isPending} onPress={togglePause} />
            <ProfileRow icon="download" label="Export chat" busy={exporter.isPending} onPress={exportChat} accessibilityHint="Saves the chat as Markdown through the share sheet" />
          </RowGroup>
          <GroupNote>
            {paused
              ? `${node.name} is paused: it is not doing anything. A message from you, here or anywhere you mention it, wakes it again.`
              : `Pause stops everything ${node.name} is doing, including its work on your computer, and it tells you what it stopped.`}
          </GroupNote>
        </View>
        <RowGroup>
          <ProfileRow first icon="trash" label="Delete node" tone="danger" busy={remove.isPending} onPress={() => void deleteNode()} accessibilityHint="Asks first" />
        </RowGroup>
      </View>
    </View>
  );
}
