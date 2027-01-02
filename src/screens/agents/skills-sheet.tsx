import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { useEnsembleSkills, useOwnerSkills, type EnsembleSkill } from '@/api/hub/thread-skills';
import { OWNER_SKILL_MODES, ownerSkillMode, setOwnerSkillMode, setSkillOn, setSuggest, skillIsOn, skillsLabel, threadSkillsCount, type ThreadSkills } from '@/api/hub/thread-skills-model';
import { AppText } from '@/components/app-text';
import { ChoiceSheet } from '@/components/choice-sheet';
import { Icon } from '@/components/icon';
import { MarkdownView } from '@/components/markdown-view';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { ComposerChip } from './team-sheet';

export type SkillsScope = 'thread' | 'new';

const SUBTITLE: Record<SkillsScope, string> = {
  thread: 'Kept with this thread until you change it. A skill you @mention, one linked on its task and a role’s skills always come with the turn.',
  new: 'The thread starts with its run profile’s choice. A skill you @mention, one linked on its task and a role’s skills always come with the turn.',
};

/**
 * The Skills picker (the web's Skills chip in the Agents composer, `components/agent/skills-picker.tsx`,
 * ensemble #672): which skills a Code thread's agent is pointed to besides the ones its messages name.
 * Ensemble's own skills for agents can be switched off and read here; the owner's go with a turn when they fit,
 * on every turn, or never; suggestions can be switched off. It changes a `ThreadSkills` choice only (null: as
 * Ensemble picks them); where it is kept is the caller's.
 */
export function SkillsSheet({ visible, value, scope, onChange, onClose }: { visible: boolean; value: ThreadSkills | null; scope: SkillsScope; onChange: (next: ThreadSkills | null) => void; onClose: () => void }) {
  const ensemble = useEnsembleSkills(visible);
  const mine = useOwnerSkills(visible);
  const [open, setOpen] = useState<string | null>(null);
  const rowStyle = { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, minHeight: 56, borderTopWidth: 1, borderTopColor: colors.line } as const;
  return (
    <ChoiceSheet visible={visible} title="Skills" subtitle={SUBTITLE[scope]} closeLabel="Done" onClose={onClose} maxHeight="86%">
      <Heading text="Ensemble’s skills" />
      {ensemble.isPending ? <Note text="Loading Ensemble’s skills…" /> : null}
      {ensemble.isError ? <Note text="Ensemble’s skills could not be loaded. Try again." /> : null}
      {(ensemble.data ?? []).map((skill) => {
        const on = skillIsOn(value, skill.name);
        const expanded = open === skill.name;
        return (
          <View key={skill.name}>
            <View style={rowStyle}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${skill.name}. ${expanded ? 'Hide what it says' : 'Read what it says'}`}
                accessibilityState={{ expanded }}
                onPress={() => {
                  haptics.tap();
                  setOpen(expanded ? null : skill.name);
                }}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="itemTitle" numberOfLines={1} style={{ color: on ? colors.tx : colors.mu2 }}>
                    {skill.name}
                  </AppText>
                  {skill.description ? (
                    <AppText variant="caption" numberOfLines={expanded ? undefined : 1}>
                      {skill.description}
                    </AppText>
                  ) : null}
                </View>
                <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={14} color={colors.mu2} />
              </Pressable>
              <Switch
                accessibilityLabel={`${skill.name}: ${on ? 'on' : 'off'}`}
                value={on}
                onValueChange={(next) => {
                  haptics.select();
                  onChange(setSkillOn(value, skill.name, next));
                }}
                trackColor={{ false: colors.s3, true: colors.green }}
                thumbColor={colors.tx}
              />
            </View>
            {expanded ? <EnsembleSkillBody skill={skill} /> : null}
          </View>
        );
      })}

      <Heading text="Your skills" />
      {mine.isPending ? <Note text="Loading your skills…" /> : null}
      {mine.isError ? <Note text="Your skills could not be loaded. Try again." /> : null}
      {mine.data && !mine.data.length ? <Note text="You have no skills yet. Skills are made on the web or the desktop app." /> : null}
      {(mine.data ?? []).map((skill) => {
        const mode = ownerSkillMode(value, skill.id);
        return (
          <View key={skill.id} style={{ paddingHorizontal: space.xl, paddingVertical: space.sm, gap: space.xs, borderTopWidth: 1, borderTopColor: colors.line }}>
            <View style={{ gap: 2 }}>
              <AppText variant="itemTitle" numberOfLines={1} style={{ color: mode === 'never' ? colors.mu2 : colors.tx }}>
                {skill.name}
              </AppText>
              {skill.description ? (
                <AppText variant="caption" numberOfLines={2}>
                  {skill.description}
                </AppText>
              ) : null}
            </View>
            <View accessibilityRole="radiogroup" accessibilityLabel={`${skill.name}: when it comes with a turn`} style={{ flexDirection: 'row', gap: 6 }}>
              {OWNER_SKILL_MODES.map((row) => {
                const selected = mode === row.id;
                return (
                  <Pressable
                    key={row.id}
                    accessibilityRole="radio"
                    accessibilityLabel={row.label}
                    accessibilityState={{ checked: selected }}
                    onPress={() => {
                      haptics.select();
                      onChange(setOwnerSkillMode(value, skill.id, row.id));
                    }}
                    style={({ pressed }) => ({
                      minHeight: 34,
                      paddingHorizontal: space.sm,
                      justifyContent: 'center',
                      borderRadius: radius.capsule,
                      borderWidth: 1,
                      borderColor: colors.line,
                      backgroundColor: selected || pressed ? colors.segmentOn : colors.s1,
                    })}>
                    <AppText variant="caption" color={selected ? 'tx' : undefined}>
                      {row.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}

      <View style={rowStyle}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="settingLabel">Suggest skills that fit each message</AppText>
        </View>
        <Switch
          accessibilityLabel={`Suggestions: ${value?.suggest !== false ? 'on' : 'off'}`}
          value={value?.suggest !== false}
          onValueChange={(next) => {
            haptics.select();
            onChange(setSuggest(value, next));
          }}
          trackColor={{ false: colors.s3, true: colors.green }}
          thumbColor={colors.tx}
        />
      </View>
      {threadSkillsCount(value) ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptics.select();
            onChange(null);
          }}
          style={({ pressed }) => ({ paddingHorizontal: space.xl, paddingVertical: space.md, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
          <AppText variant="callout" style={{ color: colors.blue }}>
            Back to Ensemble’s picks
          </AppText>
        </Pressable>
      ) : null}
    </ChoiceSheet>
  );
}

function Heading({ text }: { text: string }) {
  return (
    <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.xs, borderTopWidth: 1, borderTopColor: colors.line }}>
      <AppText variant="caption" color="mu2" accessibilityRole="header">
        {text}
      </AppText>
    </View>
  );
}

function Note({ text }: { text: string }) {
  return (
    <AppText variant="caption" style={{ paddingHorizontal: space.xl, paddingBottom: space.sm }}>
      {text}
    </AppText>
  );
}

/** One of Ensemble's own skills, read-only: what it says and its licence (the web's EnsembleSkillDialog). */
function EnsembleSkillBody({ skill }: { skill: EnsembleSkill }) {
  const facts = [`skills/${skill.name}/SKILL.md`, skill.license || null, skill.references.length ? `${skill.references.length} ${skill.references.length === 1 ? 'reference' : 'references'}` : null].filter(Boolean).join(' · ');
  return (
    <View style={{ marginHorizontal: space.xl, marginBottom: space.md, padding: space.md, gap: space.sm, borderRadius: radius.md, backgroundColor: colors.s2, borderCurve: 'continuous' }}>
      <AppText variant="caption" color="mu2">{`Ensemble’s own skill, read-only: ${facts}`}</AppText>
      {skill.body.trim() ? <MarkdownView source={skill.body} recordCards={false} /> : null}
    </View>
  );
}

/** The Skills chip over a thread's composer: the book mark and how many changes the choice makes. */
export function SkillsChip({ value, onPress }: { value: ThreadSkills | null; onPress: () => void }) {
  const count = threadSkillsCount(value);
  return <ComposerChip label={`Skills, ${skillsLabel(value)}`} onPress={onPress} leading={<Icon name="book" size={14} color={count ? colors.blue : colors.mu} />} text={count ? `Skills · ${count}` : 'Skills'} />;
}

/** The Skills row in New thread: "As Ensemble picks them", or "2 added, 1 off". */
export function SkillsField({ value, onPress }: { value: ThreadSkills | null; onPress: () => void }) {
  const count = threadSkillsCount(value);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Skills, ${skillsLabel(value)}. Change`}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={{ height: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: radius.field, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line }}>
      <Icon name="book" size={16} color={count ? colors.blue : colors.mu} />
      <AppText variant="field" numberOfLines={1} style={{ flex: 1 }}>
        {skillsLabel(value)}
      </AppText>
      <Icon name="chevronUpDown" size={14} color={colors.mu2} />
    </Pressable>
  );
}
