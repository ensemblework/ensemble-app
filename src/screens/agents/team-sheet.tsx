import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { chosenRoles, roleRunsOn, roleSkillsLine, setTeamRole, switchTeam, teamHasRoom, teamIsOn, teamLabel, teamMembers, TEAM_ROLES_MAX, type Role, type TeamChoice } from '@/api/hub/roles-model';
import { AgentLogo } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { ChoiceSheet } from '@/components/choice-sheet';
import { Icon } from '@/components/icon';
import { Tag } from '@/components/tag';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * The Team picker (the web's Team chip in the Agents composer, `components/agent/team-picker.tsx`):
 * whether a thread works as a team, and with which of the space's roles. The lead plans the work and
 * hands steps to the roles that are on, each in its own thread on the same computer. Roles and their
 * skills are made on the web or the desktop app; here a row opens to show what the role does, where it
 * runs and its skills. It changes a `TeamChoice` only; where it is kept is the caller's.
 */
export function TeamSheet({
  visible,
  value,
  roles,
  scope,
  loading,
  onChange,
  onClose,
}: {
  visible: boolean;
  value: TeamChoice;
  roles: readonly Role[];
  /** `thread`: an open thread (new threads in its project start with it); `new`: a thread about to start. */
  scope: 'thread' | 'new';
  loading?: boolean;
  onChange: (next: TeamChoice) => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const on = value.on && roles.length > 0;
  const chosen = new Set(chosenRoles(value, roles).map((role) => role.id));
  const count = chosenRoles(value, roles).filter((role) => !role.leads).length;
  const room = teamHasRoom(value, roles);
  const subtitle =
    scope === 'thread'
      ? 'The lead plans the work and hands steps to the roles that are on, each in its own thread on this computer. New threads in this project start with the same team.'
      : 'The lead plans the work and hands steps to the roles that are on, each in its own thread on the same computer.';
  return (
    <ChoiceSheet visible={visible} title="Team" subtitle={subtitle} closeLabel="Done" onClose={onClose} maxHeight="86%">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.md, borderTopWidth: 1, borderTopColor: colors.line }}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="settingLabel">Work as a team</AppText>
          <AppText variant="caption">{on ? `${count} ${count === 1 ? 'role' : 'roles'} chosen` : roles.length ? 'Off: the thread’s agent works alone' : loading ? 'Loading your roles…' : 'No roles in this space yet'}</AppText>
        </View>
        <Switch
          accessibilityLabel="Work as a team"
          value={on}
          disabled={!roles.length}
          onValueChange={(next) => {
            haptics.select();
            onChange(switchTeam(value, next, roles));
          }}
          trackColor={{ false: colors.s3, true: colors.green }}
          thumbColor={colors.tx}
        />
      </View>
      {roles.map((role) => {
        const expanded = open === role.id;
        const picked = chosen.has(role.id);
        return (
          <View key={role.id} style={{ borderTopWidth: 1, borderTopColor: colors.line, opacity: on ? 1 : 0.55 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingLeft: space.xl, paddingRight: space.xl, minHeight: 64 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${role.name}, ${roleRunsOn(role)}. ${expanded ? 'Hide details' : 'Show details'}`}
                accessibilityState={{ expanded }}
                onPress={() => {
                  haptics.tap();
                  setOpen(expanded ? null : role.id);
                }}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm }}>
                <RoleMark role={role} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <AppText variant="itemTitle" numberOfLines={1} style={{ flexShrink: 1 }}>
                      {role.name}
                    </AppText>
                    {role.leads ? <Tag label="Lead" tone="blue" /> : role.mode === 'always' ? <Tag label="Always" tone="purple" /> : null}
                  </View>
                  <AppText variant="caption" numberOfLines={1}>
                    {roleRunsOn(role)}
                  </AppText>
                </View>
                <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={14} color={colors.mu2} />
              </Pressable>
              <Switch
                accessibilityLabel={role.name}
                value={picked}
                disabled={!on || (!picked && !room)}
                onValueChange={(next) => {
                  haptics.select();
                  onChange(setTeamRole(value, role.id, next, roles));
                }}
                trackColor={{ false: colors.s3, true: colors.green }}
                thumbColor={colors.tx}
              />
            </View>
            {expanded ? <RoleDetails role={role} /> : null}
          </View>
        );
      })}
      <View style={{ paddingHorizontal: space.xl, paddingVertical: space.md, gap: 4, borderTopWidth: 1, borderTopColor: colors.line }}>
        {on && !room ? <AppText variant="caption" color="amber">{`A team has at most ${TEAM_ROLES_MAX} roles. Turn one off to add another.`}</AppText> : null}
        <AppText variant="caption" color="mu2">
          Roles and their skills are made and changed in Ensemble on the web or the desktop app.
        </AppText>
      </View>
    </ChoiceSheet>
  );
}

/** What a role does, where it runs, its file access and skills, and its instructions (view only). */
function RoleDetails({ role }: { role: Role }) {
  const facts = [roleSkillsLine(role), role.canEdit ? 'May change files' : 'Read only: it reports and changes no files', ...(role.threadsThisWeek ? [`Worked in ${role.threadsThisWeek} ${role.threadsThisWeek === 1 ? 'thread' : 'threads'} this week`] : [])];
  return (
    <View style={{ marginHorizontal: space.xl, marginBottom: space.md, padding: space.md, gap: space.xs, borderRadius: radius.md, backgroundColor: colors.s2, borderCurve: 'continuous' }}>
      {role.summary ? <AppText variant="callout">{role.summary}</AppText> : null}
      {facts.map((fact) => (
        <AppText key={fact} variant="caption">
          {fact}
        </AppText>
      ))}
      {role.instructions.trim() ? (
        <AppText variant="caption" color="mu2" numberOfLines={8} selectable>
          {role.instructions.trim()}
        </AppText>
      ) : null}
    </View>
  );
}

/** A role's mark: its agent's logo, or a people mark for a role that runs on the lead's agent. */
export function RoleMark({ role, size = 30 }: { role: Pick<Role, 'agent' | 'leads'>; size?: number }) {
  if (role.agent) return <AgentLogo engine={role.agent} size={size} />;
  return (
    <View style={{ width: size, height: size, borderRadius: radius.capsule, backgroundColor: colors.s3, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={role.leads ? 'person' : 'group'} size={Math.round(size * 0.55)} color={colors.tx2} />
    </View>
  );
}

/** The Team row in New thread: "Off", or "3 roles · Builder, Reviewer, Designer". */
export function TeamField({ value, roles, loading, onPress }: { value: TeamChoice; roles: readonly Role[]; loading: boolean; onPress: () => void }) {
  const label = teamLabel(value, roles);
  const on = teamIsOn(value, roles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? `Team, ${label.text}: ${label.names}. Change` : 'Team, off. Change'}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={{ height: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: radius.field, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line }}>
      <Icon name="group" size={16} color={on ? colors.blue : colors.mu} />
      <AppText variant="field" numberOfLines={1} style={{ flexShrink: 0 }}>
        {loading && !roles.length ? 'Loading roles…' : label.text}
      </AppText>
      <AppText variant="rowPreview" numberOfLines={1} style={{ flex: 1, color: colors.mu2 }}>
        {label.names}
      </AppText>
      <Icon name="chevronUpDown" size={14} color={colors.mu2} />
    </Pressable>
  );
}

/** The Team chip over a thread's composer: the people mark and how many roles hand work. */
export function TeamChip({ value, roles, onPress }: { value: TeamChoice | null; roles: readonly Role[]; onPress: () => void }) {
  const members = teamMembers(value, roles);
  return (
    <ComposerChip
      label={members.length ? `Team, ${members.length} ${members.length === 1 ? 'role' : 'roles'}` : 'Team, off'}
      onPress={onPress}
      leading={<Icon name="group" size={14} color={members.length ? colors.blue : colors.mu} />}
      text={members.length ? `Team · ${members.length}` : 'Team'}
    />
  );
}

/** A small chip over the composer that opens one of the next message's settings. */
export function ComposerChip({ label, text, leading, onPress }: { label: string; text: string; leading?: React.ReactNode; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. Change`}
      hitSlop={4}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 32,
        paddingHorizontal: space.sm,
        borderRadius: radius.capsule,
        borderWidth: 1,
        borderColor: colors.line,
        backgroundColor: pressed ? colors.s2 : colors.s1,
      })}>
      {leading}
      <AppText variant="caption" color="tx" numberOfLines={1} style={{ maxWidth: 180 }}>
        {text}
      </AppText>
      <Icon name="chevronDown" size={11} color={colors.mu2} />
    </Pressable>
  );
}
