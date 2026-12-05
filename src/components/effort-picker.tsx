import { Pressable, Switch, View } from 'react-native';

import { EFFORT_LABEL, contextChoice, tuningLabel, type AgentChoice, type PickerModel } from '@/api/hub/models-view';
import { AppText } from '@/components/app-text';
import { ChoiceSheet } from '@/components/choice-sheet';
import { Icon } from '@/components/icon';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

/** Whether the model has anything to tune: thinking levels, more than one context window, or fast mode. */
export function hasTuning(model: PickerModel | null): boolean {
  return Boolean(model && (model.levels.length || model.contexts.length || model.fast));
}

type PickerProps = {
  value: AgentChoice;
  model: PickerModel | null;
  onChange: (value: AgentChoice) => void;
};

/**
 * The model's thinking level ("effort"), context window and fast mode, as the web's thinking picker
 * (`TuningPicker`): Auto plus the levels the model takes, the context sizes it offers ("200K", "922K"),
 * and fast mode where it has one. Nothing the model does not take is offered.
 */
export function EffortPicker({ value, model, onChange }: PickerProps) {
  if (!model) return null;
  const auto = model.defaultEffort ? `Auto (${EFFORT_LABEL[model.defaultEffort]})` : 'Auto';
  return (
    <View style={{ gap: space.lg, paddingHorizontal: space.xl, paddingBottom: space.lg }}>
      {model.levels.length ? (
        <View style={{ gap: space.sm }}>
          <AppText variant="meta" style={{ fontWeight: '500' }}>
            Thinking
          </AppText>
          <Pills
            label="Thinking"
            options={[{ id: 'default', text: auto }, ...model.levels.map((level) => ({ id: level as string, text: EFFORT_LABEL[level] }))]}
            value={value.effort}
            onChange={(effort) => onChange({ ...value, effort })}
          />
        </View>
      ) : null}
      {model.contexts.length ? (
        <View style={{ gap: space.sm }}>
          <AppText variant="meta" style={{ fontWeight: '500' }}>
            Context window
          </AppText>
          <Pills
            label="Context window"
            options={model.contexts.map((row) => ({ id: row.id, text: contextChoice(row), hint: row.id === 'long_context' ? 'Long context' : 'Standard' }))}
            value={value.context ?? 'default'}
            onChange={(id) => onChange({ ...value, context: id === 'long_context' ? 'long_context' : undefined })}
          />
        </View>
      ) : model.sizes ? (
        <AppText variant="caption">{`${model.sizes[0]!.toUpperCase()}${model.sizes.slice(1)}.`}</AppText>
      ) : null}
      {model.fast ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="settingLabel">Fast mode</AppText>
            <AppText variant="caption">Faster output; uses more of your plan.</AppText>
          </View>
          <Switch
            accessibilityLabel="Fast mode"
            value={value.fast === true}
            onValueChange={(on) => {
              haptics.select();
              onChange({ ...value, fast: on || undefined });
            }}
            trackColor={{ false: colors.s3, true: colors.green }}
            thumbColor={colors.tx}
          />
        </View>
      ) : null}
    </View>
  );
}

function Pills({ label, options, value, onChange }: { label: string; options: { id: string; text: string; hint?: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {options.map((option) => {
        const on = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityLabel={option.hint ? `${option.hint}, ${option.text}` : option.text}
            accessibilityState={{ checked: on }}
            onPress={() => {
              if (on) return;
              haptics.select();
              onChange(option.id);
            }}
            style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.capsule, backgroundColor: on ? colors.buttonLight : colors.s2, borderWidth: 1, borderColor: on ? colors.buttonLight : colors.line }}>
            <AppText variant="filterLabel" style={{ color: on ? colors.buttonLightText : colors.tx2 }}>
              {option.text}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** `EffortPicker` in a sheet over the screen, with Done. */
export function EffortSheet({ visible, value, model, onChange, onClose, subtitle }: PickerProps & { visible: boolean; onClose: () => void; subtitle?: string }) {
  return (
    <ChoiceSheet visible={visible} title="Thinking and context" subtitle={subtitle} closeLabel="Done" onClose={onClose}>
      <EffortPicker value={value} model={model} onChange={onChange} />
    </ChoiceSheet>
  );
}

/**
 * The thinking level and context size as a field ("Thinking · Extra high · 922K"). Nothing for a model
 * with no thinking, context or fast setting.
 */
export function EffortField({ value, model, onPress, disabled }: { value: AgentChoice | null; model: PickerModel | null; onPress: () => void; disabled?: boolean }) {
  if (!value || !hasTuning(model)) return null;
  const text = tuningLabel(value, model) || 'Default';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Thinking and context: ${text}. Change`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => ({
        height: 50,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        borderRadius: radius.field,
        backgroundColor: pressed ? colors.s2 : colors.s1,
        borderWidth: 1,
        borderColor: colors.line,
        opacity: disabled ? 0.6 : 1,
      })}>
      <Icon name="thinking" size={17} color={colors.tx2} />
      <AppText variant="field" numberOfLines={1} style={{ flex: 1 }}>
        {text}
      </AppText>
      <Icon name="chevronUpDown" size={14} color={colors.mu2} />
    </Pressable>
  );
}
