import { View } from 'react-native';

import { CHARTER_MAX, NAME_MAX, ROLE_MAX, handleInput } from '@/api/node/nodes-handle';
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
}) {
  return (
    <View style={{ gap: 12 }}>
      <Field label="Name" hint="Unique among your nodes." error={errors.name}>
        <TextField accessibilityLabel="Name" value={name} onChangeText={onName} placeholder={placeholders?.name ?? 'Scout'} maxLength={NAME_MAX} invalid={Boolean(errors.name)} autoCorrect={false} returnKeyType="next" />
      </Field>
      <Field label="Handle" hint={slugFollowsName ? 'How you @mention it. It follows the name until you change it.' : 'How you @mention it.'} error={errors.slug}>
        <HandleInput value={slug} onChangeText={(value) => onSlug(handleInput(value))} invalid={Boolean(errors.slug)} />
      </Field>
      <Field label="Role" hint="One or two words: what it is in your team." error={errors.role}>
        <TextField accessibilityLabel="Role" value={role} onChangeText={onRole} placeholder={placeholders?.role ?? 'researcher'} maxLength={ROLE_MAX} invalid={Boolean(errors.role)} autoCapitalize="none" />
      </Field>
      <View style={{ gap: 8, marginTop: 4 }}>
        <Field label="Appearance" error={errors.look}>
          <AppearancePicker value={look} onChange={onLook} />
        </Field>
      </View>
    </View>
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
