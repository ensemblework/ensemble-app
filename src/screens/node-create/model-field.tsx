import { View } from 'react-native';

import { useNodeDirectory, useNodeModels, type NodeModels } from '@/api/node/nodes';
import { AgentGlyph, modelEngine } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space } from '@/theme';

import { ActionMenu, type MenuGroup } from './action-menu';
import { defaultOption, modelFieldLabel, modelSections, optionLabel, type ModelPick } from './models';

/** The models to offer: the full list once it loads, else the bootstrap's included models. */
export function useModelChoices(): NodeModels | undefined {
  const full = useNodeModels();
  const directory = useNodeDirectory();
  return full.data ?? directory.data?.models;
}

/** Menu groups for a model menu: the default first, then each group. */
export function modelMenuGroups(models: NodeModels | undefined, pick: ModelPick, onPick: (pick: ModelPick) => void): MenuGroup[] {
  return [
    {
      key: 'default',
      items: [
        {
          key: 'default',
          label: modelFieldLabel(models, { provider: null, model: null }),
          checked: !pick.model,
          onPress: () => onPick({ provider: null, model: null }),
        },
      ],
    },
    ...modelSections(models).map((group) => ({
      key: group.key,
      title: group.sub ? `${group.title} · ${group.sub}` : group.title,
      items: group.options.map((option) => ({
        key: `${option.provider}:${option.model}`,
        label: optionLabel(option),
        checked: pick.model === option.model && (pick.provider === null || pick.provider === option.provider),
        onPress: () => onPick({ provider: option.provider, model: option.model }),
      })),
    })),
  ];
}

/** The Chat model field (the model's vendor logo, its name and a chevron), opening the model menu. */
export function ModelField({ value, onChange }: { value: ModelPick; onChange: (pick: ModelPick) => void }) {
  const models = useModelChoices();
  const text = modelFieldLabel(models, value);
  return (
    <ActionMenu stretch label={`Chat model: ${text}`} groups={modelMenuGroups(models, value, onChange)}>
      <View
        style={{
          height: 48,
          borderRadius: radius.md,
          borderCurve: 'continuous',
          backgroundColor: colors.s1,
          borderWidth: 1,
          borderColor: colors.line,
          paddingHorizontal: space.lg,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        }}>
        <AgentGlyph engine={modelEngine(value.model ?? defaultOption(models)?.model, value.model ? value.provider : defaultOption(models)?.provider)} size={16} />
        <AppText variant="body" numberOfLines={1} style={{ flex: 1, fontWeight: '500' }}>
          {text}
        </AppText>
        <Icon name="chevronDown" size={16} color={colors.mu} />
      </View>
    </ActionMenu>
  );
}
