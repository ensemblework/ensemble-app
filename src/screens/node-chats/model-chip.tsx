import { Alert, View } from 'react-native';

import { thinkingOf, useNodeDirectory, useUpdateNode, type NodeChanges, type ThinkingLevel } from '@/api/node/nodes';
import { isPermissionMode, nodePermissionMode, PERMISSION_MODES, useSetPermissionMode, type PermissionMode } from '@/api/node/permission-mode';
import { AgentGlyph, modelEngine } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius } from '@/theme';
import { haptics } from '@/utils/haptics';
import { ActionMenu, type MenuGroup } from '@/screens/node-create/action-menu';
import { modelMenuGroups, useModelChoices } from '@/screens/node-create/model-field';
import { defaultOption, modelValue } from '@/screens/node-create/models';

/** The thinking levels, as the node's settings name them. */
const THINKING: { level: ThinkingLevel; label: string; value: string }[] = [
  { level: 'low', label: 'Low · fast', value: 'Low' },
  { level: 'medium', label: 'Medium', value: 'Medium' },
  { level: 'high', label: 'High', value: 'High' },
];

/** The chip names the mode only when it is not the default (Review only). */
const PERMISSION_SHORT: Record<PermissionMode, string | null> = { ask: 'Ask first', review: null, unattended: 'Unattended' };

/**
 * One quiet chip by Send in a direct chat (DESIGN_SPEC §7): the model's vendor logo, "GPT-5 mini · Low" (and the
 * permission mode when it is not the default, "· Ask first") and a chevron. It opens one menu with the node's
 * model, thinking level and agent permission mode, the same choices as its settings, saved at once.
 */
export function ModelChip({ nodeId }: { nodeId: string }) {
  const directory = useNodeDirectory();
  const models = useModelChoices();
  const update = useUpdateNode();
  const permissionMode = useSetPermissionMode();
  const node = directory.data?.nodes.find((row) => row.id === nodeId);
  if (!node) return null;
  const pick = { provider: node.provider ?? null, model: node.model ?? null };
  const thinking = thinkingOf(node);
  const thinkingWord = THINKING.find((row) => row.level === thinking)!.value;
  const fallback = defaultOption(models);
  const engine = modelEngine(node.model ?? fallback?.model, node.model ? node.provider : fallback?.provider);
  const model = modelValue(models, pick);
  // A mode on its way shows at once (the settings' own hook, which puts it back if the hub refuses).
  const permission: PermissionMode = isPermissionMode(permissionMode.pending) ? permissionMode.pending : nodePermissionMode(node);
  const permissionWord = PERMISSION_SHORT[permission];
  const save = (changes: NodeChanges) =>
    update.mutate(
      { id: node.id, changes },
      {
        onSuccess: () => haptics.success(),
        onError: (error) => Alert.alert("Couldn't change that", error instanceof Error ? error.message : 'Try again.'),
      },
    );
  const groups: MenuGroup[] = [
    ...modelMenuGroups(models, pick, (next) => save(next)).map((group, index) => (index === 0 ? { ...group, title: group.title ?? 'Model' } : group)),
    {
      key: 'thinking',
      title: 'Thinking',
      items: THINKING.map((row) => ({ key: `thinking:${row.level}`, label: row.label, checked: row.level === thinking, onPress: () => row.level !== thinking && save({ effort: row.level }) })),
    },
    {
      key: 'permission',
      title: 'Agent permissions',
      items: PERMISSION_MODES.map((row) => ({
        key: `permission:${row.id}`,
        label: row.title,
        checked: row.id === permission,
        // The hub keeps it with the node's other autonomy settings (`PATCH /api/node/nodes/:id`).
        onPress: () => row.id !== permission && permissionMode.set(node, row.id),
      })),
    },
  ];
  return (
    <ActionMenu label={`${node.name}'s model, thinking and permissions: ${model}, ${thinkingWord}${permissionWord ? `, ${permissionWord}` : ''}`} groups={groups}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 30, maxWidth: 220, paddingHorizontal: 8, borderRadius: radius.capsule, opacity: update.isPending || permissionMode.isPending ? 0.6 : 1 }}>
        <AgentGlyph engine={engine} size={13} color={colors.mu} />
        <AppText variant="caption" numberOfLines={1} style={{ fontSize: 12.5, color: colors.mu, flexShrink: 1 }}>
          {[model, thinkingWord, permissionWord].filter(Boolean).join(' · ')}
        </AppText>
        <Icon name="chevronDown" size={12} />
      </View>
    </ActionMenu>
  );
}
