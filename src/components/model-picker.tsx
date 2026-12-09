import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { modelSubtitle, sourceNote, modelOf, modelTitle, fitChoice, type AgentChoice, type PickerAgent } from '@/api/hub/models-view';
import { AgentLogo } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { ChoiceRow, ChoiceSheet } from '@/components/choice-sheet';
import { Icon } from '@/components/icon';
import { colors, radius, space, type } from '@/theme';
import { haptics } from '@/utils/haptics';

/** The first row, for no choice: Auto follows the task's complexity tier ("Medium task → Claude Code · Sonnet 5.5"). */
export type AutoChoice = { title?: string; text: string; choice: AgentChoice | null };

type SheetProps = {
  visible: boolean;
  /** From `agentOptions` (`src/api/hub/models-view.ts`). */
  agents: readonly PickerAgent[];
  value: AgentChoice | null;
  auto?: AutoChoice | null;
  /** Where the agents run, under the title ("On Akash's-HomeServer"). */
  subtitle?: string;
  onPick: (choice: AgentChoice | null) => void;
  onClose: () => void;
};

/**
 * Who does the work, as one list: each agent once, as a group header with its real logo, its name and
 * whether it is signed in; under it its models, each titled by the model's own name, with the agent's
 * full name and the model's context size, thinking levels and cost as the subtitle. Only agents that can
 * run now are listed (signed in, a key that works), and the current one. The thinking level and context
 * window are picked with `EffortSheet` (`effort-picker.tsx`).
 */
export function ModelPickerSheet({ visible, agents, value, auto, subtitle, onPick, onClose }: SheetProps) {
  const [query, setQuery] = useState('');
  const shown = value ?? auto?.choice ?? null;
  const usable = useMemo(() => agents.filter((row) => row.ready || row.id === shown?.provider), [agents, shown?.provider]);
  const needle = query.trim().toLowerCase();
  const total = usable.reduce((sum, row) => sum + row.models.length, 0);
  const groups = useMemo(
    () =>
      usable
        .map((agent) => ({ agent, models: agent.models.filter((model) => !needle || model.label.toLowerCase().includes(needle) || model.id.toLowerCase().includes(needle) || agent.label.toLowerCase().includes(needle)) }))
        .filter((group) => group.models.length || !needle || group.agent.label.toLowerCase().includes(needle)),
    [usable, needle],
  );
  const isCurrent = (provider: string, model: string) => value !== null && value.provider === provider && (value.model || '') === model;
  const choose = (next: AgentChoice | null) => {
    haptics.select();
    onPick(next === null ? null : fitChoice(next, modelOf(agents, next)));
    setQuery('');
    onClose();
  };

  return (
    // It has a search field: on an iPad a centred card, which keeps above the keyboard (not a popover).
    <ChoiceSheet
      popover={false}
      visible={visible}
      title="Agent and model"
      subtitle={subtitle}
      maxHeight="86%"
      onClose={() => {
        setQuery('');
        onClose();
      }}
      header={
        total > 10 ? (
          <View style={{ marginHorizontal: space.lg, marginBottom: space.sm, height: 40, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.sm, backgroundColor: colors.s2 }}>
            <Icon name="search" size={15} color={colors.mu} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={`Search ${total} models`}
              placeholderTextColor={colors.mu2}
              accessibilityLabel="Search models"
              autoCorrect={false}
              autoCapitalize="none"
              style={[type.small, { flex: 1, color: colors.tx }]}
            />
          </View>
        ) : null
      }>
      {auto && !needle ? (
        <ChoiceRow
          first
          title={auto.title ?? 'Auto: match the task'}
          detail={auto.text}
          leading={<AgentLogo engine="ensemble" size={30} />}
          selected={value === null}
          onPress={() => choose(null)}
        />
      ) : null}
      {groups.map((group, index) => {
        const { agent } = group;
        const listsDefault = agent.models.some((row) => row.isDefault);
        return (
          <View key={agent.id} accessibilityRole="list" accessibilityLabel={agent.label}>
            <View
              accessibilityRole="header"
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.xs, borderTopWidth: index === 0 && !(auto && !needle) ? 0 : 1, borderTopColor: colors.line, backgroundColor: colors.s1 }}>
              <AgentLogo engine={agent.id} size={28} accessibilityLabel={agent.label} />
              <View style={{ flex: 1 }}>
                <AppText variant="cardTitle" numberOfLines={1}>
                  {agent.label}
                </AppText>
                {agent.note ? (
                  <AppText variant="caption" numberOfLines={1} style={{ color: agent.ready ? colors.mu : colors.red }}>
                    {agent.note}
                  </AppText>
                ) : null}
              </View>
            </View>
            {/* "<Agent> default" only when no listed model is the agent's own default. */}
            {agent.source === 'plans' && !needle && !listsDefault ? (
              <ChoiceRow first inset title={`${agent.label} default`} detail={`${agent.label} · the model set in the agent itself`} selected={isCurrent(agent.id, '')} onPress={() => choose({ provider: agent.id, model: '', effort: 'default' })} />
            ) : null}
            {group.models.map((model, row) => (
              <ChoiceRow
                key={model.id}
                first={row === 0 && (agent.source !== 'plans' || Boolean(needle) || listsDefault)}
                inset
                title={model.label}
                detail={model.unavailable ?? modelSubtitle(agent, model)}
                disabled={Boolean(model.unavailable)}
                trailing={model.badge ? <Badge text={model.badge} /> : model.isDefault && agent.source === 'plans' ? <Badge text="default" /> : null}
                selected={isCurrent(agent.id, model.id)}
                onPress={() => choose({ provider: agent.id, model: model.id, effort: shown?.effort ?? 'default', context: shown?.context, fast: shown?.fast })}
              />
            ))}
            {!group.models.length && agent.source !== 'plans' ? (
              <AppText variant="caption" style={{ paddingHorizontal: space.xl + 40, paddingBottom: space.md }}>
                {agent.ready ? `${agent.label} listed no models here.` : `${agent.label}: ${agent.note}.`}
              </AppText>
            ) : null}
          </View>
        );
      })}
      {!groups.length ? (
        <AppText variant="callout" style={{ paddingHorizontal: space.xl, paddingBottom: space.xl, color: colors.mu }}>
          {needle ? 'No model matches.' : 'No agent is ready on this computer. Sign in to an AI plan there, or add a key in Settings on the web.'}
        </AppText>
      ) : null}
    </ChoiceSheet>
  );
}

function Badge({ text }: { text: string }) {
  return (
    <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.capsule, backgroundColor: colors.s3 }}>
      <AppText variant="badge">{text}</AppText>
    </View>
  );
}

type FieldProps = {
  agents: readonly PickerAgent[];
  value: AgentChoice | null;
  auto?: AutoChoice | null;
  onPress: () => void;
  disabled?: boolean;
  /** Shown instead of the choice while the agents load or none can run. */
  placeholder?: string;
};

/**
 * The chosen agent and model as a field: the agent's logo, the model's name, and under it the agent's
 * name, where it is paid from and its cost ("Copilot · your plan · medium cost"). Opens the picker.
 */
export function ModelField({ agents, value, auto, onPress, disabled, placeholder }: FieldProps) {
  const shown = value ?? auto?.choice ?? null;
  const agent = shown ? agents.find((row) => row.id === shown.provider) : undefined;
  const model = modelOf(agents, shown);
  const title = value === null && auto ? (auto.title ?? 'Auto') : shown ? modelTitle(agents, shown) : (placeholder ?? 'Choose who does the work');
  const detail = value === null && auto ? auto.text : shown ? [agent?.label, sourceNote(agent, model)].filter(Boolean).join(' · ') : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Agent and model: ${title}${detail ? `, ${detail}` : ''}. Change`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => ({
        minHeight: 58,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingHorizontal: 14,
        paddingVertical: space.sm,
        borderRadius: radius.field,
        backgroundColor: pressed ? colors.s2 : colors.s1,
        borderWidth: 1,
        borderColor: colors.line,
        opacity: disabled ? 0.6 : 1,
      })}>
      <AgentLogo engine={value === null && auto ? 'ensemble' : (shown?.provider ?? null)} size={30} />
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="field" numberOfLines={1}>
          {title}
        </AppText>
        {detail ? (
          <AppText variant="caption" numberOfLines={1}>
            {detail}
          </AppText>
        ) : null}
      </View>
      <Icon name="chevronUpDown" size={14} color={colors.mu2} />
    </Pressable>
  );
}
