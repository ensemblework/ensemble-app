import { Pressable, View } from 'react-native';

import type { NodeRole } from '@/api/node/bootstrap';
import { CHARTER_MAX, NAME_MAX, ROLE_MAX, handleInput } from '@/api/node/nodes-handle';
import { roleHint, roleSuggestions } from '@/api/node/roles';
import { AppText } from '@/components/app-text';
import { colors, radius } from '@/theme';
import type { NodeAppearance } from '@/components/node-face-model';

import { AppearancePicker, HandleInput } from './appearance-picker';
import { Field, TextField } from './ui';

export type BasicsErrors = { name?: string | null; slug?: string | null; role?: string | null; look?: string | null };

/** Name, Handle, Role and Appearance (design 12), shared by Create node and Edit node. */
export function NodeBasicsFields({
  name,
  slug,
  role,
  look,
  onName,
  onSlug,
  onRole,
  onLook,
  errors,
  slugFollowsName,
  placeholders,
  roles,
}: {
  name: string;
  slug: string;
  role: string;
  look: NodeAppearance;
  onName: (value: string) => void;
  onSlug: (value: string) => void;
  onRole: (value: string) => void;
  onLook: (look: NodeAppearance) => void;
  errors: BasicsErrors;
  slugFollowsName: boolean;
  placeholders?: { name?: string; role?: string };
  /** The owner's Roles in Ensemble, from Node's bootstrap: the field offers them and says which one it is. */
  roles?: readonly NodeRole[];
}) {
  const offered = roleSuggestions(roles, role);
  return (
    <View style={{ gap: 12 }}>
      <Field label="Name" hint="Unique among your nodes." error={errors.name}>
        <TextField accessibilityLabel="Name" value={name} onChangeText={onName} placeholder={placeholders?.name ?? 'Scout'} maxLength={NAME_MAX} invalid={Boolean(errors.name)} autoCorrect={false} returnKeyType="next" />
      </Field>
      <Field label="Handle" hint={slugFollowsName ? 'How you @mention it. It follows the name until you change it.' : 'How you @mention it.'} error={errors.slug}>
        <HandleInput value={slug} onChangeText={(value) => onSlug(handleInput(value))} invalid={Boolean(errors.slug)} />
      </Field>
      <Field label="Role" hint={roleHint(roles, role)} error={errors.role}>
        <TextField accessibilityLabel="Role" value={role} onChangeText={onRole} placeholder={placeholders?.role ?? 'researcher'} maxLength={ROLE_MAX} invalid={Boolean(errors.role)} autoCapitalize="none" autoCorrect={false} />
        {offered.length ? (
          <View accessibilityLabel="Your roles in Ensemble" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {offered.map((option) => (
              <RoleChip key={option.id} role={option} onPress={() => onRole(option.name)} />
            ))}
          </View>
        ) : null}
      </Field>
      <View style={{ gap: 8, marginTop: 4 }}>
        <Field label="Appearance" error={errors.look}>
          <AppearancePicker value={look} onChange={onLook} />
        </Field>
      </View>
    </View>
  );
}

/** One of the owner's roles, offered under the Role field (the web's list of roles while typing). */
function RoleChip({ role, onPress }: { role: NodeRole; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Use the role ${role.name}`}
      accessibilityHint={role.summary.trim() || undefined}
      hitSlop={{ top: 2, bottom: 2 }}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 36,
        paddingHorizontal: 12,
        borderRadius: radius.capsule,
        backgroundColor: pressed ? colors.segmentOn : colors.s1,
        borderWidth: 1,
        borderColor: colors.line,
        justifyContent: 'center',
      })}>
      <AppText variant="caption" style={{ color: colors.tx }} numberOfLines={1}>
        {role.name}
      </AppText>
    </Pressable>
  );
}

export const INSTRUCTIONS_HINT = 'It reads these with every message. You can change them later in its settings.';
export const INSTRUCTIONS_PLACEHOLDER = [
  'What it is for, what it does itself and how it reports. For example:',
  'You keep our website’s content current.',
  '– Small edits you make yourself; bigger changes go to a coding agent session.',
  '– Check pages against our house style.',
].join('\n');

/** The Instructions box (design 13). */
export function InstructionsField({ value, onChange, hint = INSTRUCTIONS_HINT, autoFocus }: { value: string; onChange: (value: string) => void; hint?: string; autoFocus?: boolean }) {
  return (
    <Field label="Instructions" hint={hint}>
      <TextField
        accessibilityLabel="Instructions"
        value={value}
        onChangeText={onChange}
        placeholder={INSTRUCTIONS_PLACEHOLDER}
        multiline
        minHeight={190}
        maxLength={CHARTER_MAX}
        autoFocus={autoFocus}
        scrollEnabled={false}
      />
    </Field>
  );
}
