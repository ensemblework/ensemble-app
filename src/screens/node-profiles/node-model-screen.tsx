import { ActivityIndicator, Pressable, View } from 'react-native';

import { useAssignSettings, defaultProfile, quickProfile } from '@/api/hub/run-profiles';
import { useNodeDirectory, useUpdateNode, type ModelOption, type NodeInfo } from '@/api/node/nodes';
import { AgentGlyph, modelEngine } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { engineLabel } from '@/screens/agents/agent-mark';
import { useModelChoices } from '@/screens/node-create/model-field';
import { defaultOption, modelDetail, modelSections, shortModelLabel, type ModelPick } from '@/screens/node-create/models';
import { FormError } from '@/screens/node-create/ui';
import { colors, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { GroupNote, GroupTitle, ProfileError, ProfileGone, ProfileLoading, ProfilePage, RowGroup } from './profile-ui';

/**
 * Model, from the node profile: the chat model it thinks and talks with,
 * grouped as the web lists them (Included, Your API keys, AI plans on your
 * computers), each with its vendor mark and the web's line under it. A tap
 * saves at once. Under the list, which run profile its agent sessions use
 * (read only: run profiles are changed on the web or in Assign).
 */
export function NodeModelScreen({ nodeId }: { nodeId: string }) {
  const directory = useNodeDirectory();
  const node = directory.data?.nodes.find((row) => row.id === nodeId);
  return (
    <ProfilePage title="Model">
      {node ? (
        <ModelList node={node} />
      ) : directory.isPending ? (
        <ProfileLoading />
      ) : directory.isError ? (
        <ProfileError title="Couldn't load this node" onRetry={() => void directory.refetch()} />
      ) : (
        <ProfileGone title="This node is gone" body="It may have been deleted." />
      )}
    </ProfilePage>
  );
}

const same = (option: Pick<ModelOption, 'provider' | 'model'>, pick: ModelPick) => pick.model === option.model && (pick.provider === null || pick.provider === option.provider);

function ModelList({ node }: { node: NodeInfo }) {
  const models = useModelChoices();
  const update = useUpdateNode({ optimistic: true });
  const pick: ModelPick = { provider: node.provider ?? null, model: node.model ?? null };
  const fallback = defaultOption(models);
  const choose = (next: ModelPick) => {
    // One save at a time: a second tap while the first is on its way could leave a refused model showing.
    if (update.isPending) return;
    if (next.model === pick.model && (next.provider ?? null) === (pick.provider ?? null)) return;
    update.mutate({ id: node.id, changes: next });
  };
  const saving = update.isPending ? update.variables?.changes : undefined;

  return (
    <View>
      <AppText variant="note" style={{ marginHorizontal: 4, marginTop: space.xs }}>
        The model this node thinks and talks with. The coding agents it runs on your computer use their own models, from your run profile unless you name one.
      </AppText>
      <View style={{ height: space.xl }} />
      <RowGroup>
        <ModelRow
          first
          label={fallback ? `Default · ${shortModelLabel(fallback.label)}` : 'Default'}
          detail="Included with Ensemble"
          mark={modelEngine(fallback?.model, fallback?.provider)}
          selected={!pick.model}
          busy={saving !== undefined && !saving.model}
          disabled={update.isPending}
          onPress={() => choose({ provider: null, model: null })}
        />
      </RowGroup>
      {modelSections(models).map((group, index, all) => (
        <View key={group.key}>
          {all[index - 1]?.title === group.title ? <View style={{ height: space.md }} /> : <GroupTitle title={group.title} />}
          {group.sub ? (
            <AppText variant="caption" style={{ marginHorizontal: 4, marginBottom: space.xs }}>
              {group.sub}
            </AppText>
          ) : null}
          <RowGroup>
            {group.options.map((option, index) => (
              <ModelRow
                key={`${option.provider}:${option.model}`}
                first={index === 0}
                label={shortModelLabel(option.label)}
                detail={modelDetail(option)}
                mark={modelEngine(option.model, option.provider)}
                selected={same(option, pick)}
                busy={saving?.model === option.model && saving.provider === option.provider}
                disabled={update.isPending}
                onPress={() => choose({ provider: option.provider, model: option.model })}
              />
            ))}
          </RowGroup>
        </View>
      ))}
      <FormError text={update.error ? `Couldn't change the model: ${update.error.message}` : null} />
      <AgentSessions node={node} />
    </View>
  );
}

function ModelRow({ label, detail, mark, selected, busy, onPress, first, disabled }: { label: string; detail: string; mark: string; selected: boolean; busy: boolean; onPress: () => void; first?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${label}, ${detail}`}
      accessibilityState={{ selected, checked: selected, busy, disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={() => {
        if (!selected) haptics.select();
        onPress();
      }}
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.s2 : 'transparent' })}>
      {first ? null : <View style={{ height: 1, marginLeft: space.lg + 22 + 12, backgroundColor: colors.line }} />}
      <View style={{ minHeight: 56, paddingHorizontal: space.lg, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 22, alignItems: 'center' }}>
          <AgentGlyph engine={mark} size={18} color={colors.tx2} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" numberOfLines={1}>
            {label}
          </AppText>
          <AppText variant="caption" numberOfLines={1}>
            {detail}
          </AppText>
        </View>
        <View style={{ width: 20, alignItems: 'center' }}>{busy ? <ActivityIndicator size="small" color={colors.mu} /> : selected ? <Icon name="check" size={17} color={colors.tx} /> : null}</View>
      </View>
    </Pressable>
  );
}

/** "Agent sessions use: Quick (Ensemble · its default model), unless your message names another agent or model." */
function AgentSessions({ node }: { node: NodeInfo }) {
  const settings = useAssignSettings();
  if (!settings.data) return null;
  const saved = settings.data.runProfiles;
  const named = node.runProfileId ? saved.find((row) => row.id === node.runProfileId) : undefined;
  const profile = named ?? defaultProfile(saved, settings.data.defaultRunProfileId, quickProfile(settings.data.orchestration));
  const model = profile.model.includes('::') ? profile.model.slice(profile.model.indexOf('::') + 2) : profile.model;
  const line = [engineLabel(profile.engine || 'ensemble'), model && !['default', 'auto'].includes(model.toLowerCase()) ? model : 'its default model', profile.effort && profile.effort !== 'default' ? `${profile.effort} thinking` : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={{ marginTop: space.xxl }}>
      <RowGroup>
        <View accessible style={{ flexDirection: 'row', gap: 12, paddingHorizontal: space.lg, paddingVertical: 14 }}>
          <View style={{ width: 22, alignItems: 'center', paddingTop: 1 }}>
            <Icon name="terminal" size={18} color={colors.mu} />
          </View>
          <AppText variant="note" style={{ flex: 1 }}>
            {'Agent sessions use: '}
            <AppText variant="note" style={{ color: colors.tx, fontWeight: '600' }}>
              {profile.name}
            </AppText>
            {` (${line}), unless your message names another agent or model.`}
          </AppText>
        </View>
      </RowGroup>
      <GroupNote>Run profiles are changed in Assign and on the web.</GroupNote>
    </View>
  );
}
