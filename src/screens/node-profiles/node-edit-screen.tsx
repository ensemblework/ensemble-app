import { usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import type { NodeRole } from '@/api/node/bootstrap';
import { useNodeDirectory, useUpdateNode, type NodeInfo } from '@/api/node/nodes';
import { handleProblem, nameProblem, refusedField } from '@/api/node/nodes-handle';
import { lookRefusal } from '@/api/node/nodes-look';
import { colors, space } from '@/theme';
import { goBackOr } from '@/utils/go-back';
import { ModelField } from '@/screens/node-create/model-field';
import { InstructionsField, NodeBasicsFields } from '@/screens/node-create/node-fields';
import { Field, FormError, PrimaryButton, SheetTitle } from '@/screens/node-create/ui';

import { confirmDiscard } from './confirm';
import { formOf, nodeChanges, type NodeForm } from './node-changes';
import { ProfileError, ProfileGone, ProfileLoading, screenTop } from './profile-ui';

/**
 * Edit node (sheet over the node profile): the Create node fields (name,
 * handle, role, appearance, instructions, chat model) with Save. Not drawn in
 * the mockups; it reuses designs 12 and 13 so Edit on the profile works.
 */
export function NodeEditScreen({ nodeId, focus }: { nodeId: string; focus?: string }) {
  const insets = useSafeAreaInsets();
  const directory = useNodeDirectory();
  const node = directory.data?.nodes.find((row) => row.id === nodeId);
  const close = useCallback(() => goBackOr({ pathname: '/node/node-profile/[nodeId]', params: { nodeId } }), [nodeId]);

  if (!node) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: space.screen, paddingTop: space.screen + screenTop(insets.top), gap: 16 }}>
        <SheetTitle title="Edit node" size="medium" onClose={close} />
        {directory.isPending ? (
          <ProfileLoading />
        ) : directory.isError ? (
          <ProfileError title="Couldn't load this node" onRetry={() => void directory.refetch()} />
        ) : (
          <ProfileGone title="This node is gone" body="It may have been deleted." />
        )}
      </View>
    );
  }
  return <EditForm node={node} others={directory.data?.nodes.filter((row) => row.id !== node.id) ?? []} roles={directory.data?.roles} focusInstructions={focus === 'instructions'} onDone={close} />;
}

function EditForm({ node, others, roles, focusInstructions, onDone }: { node: NodeInfo; others: NodeInfo[]; roles: readonly NodeRole[] | undefined; focusInstructions: boolean; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const update = useUpdateNode();
  const [form, setForm] = useState<NodeForm>(() => formOf(node));
  const [refused, setRefused] = useState<{ name?: string; slug?: string; look?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const names = others.map((row) => row.name);
  const handles = new Set(others.map((row) => row.slug));
  const errors = {
    name: refused.name ?? nameProblem(form.name, names),
    slug: refused.slug ?? handleProblem(form.slug, handles),
    role: form.role.trim() ? null : 'Give it a role.',
    look: refused.look,
  };
  const changes = nodeChanges(node, form);
  const dirty = Object.keys(changes).length > 0;
  const [saved, setSaved] = useState(false);

  // Changes not saved: closing (the close button, a swipe down, Back) asks first.
  usePreventRemove(dirty && !saved, ({ repeat }) => {
    void confirmDiscard('Discard your changes?', 'What you changed here is not saved.').then((discard) => discard && repeat());
  });
  // Saved: close once the guard is off.
  useEffect(() => {
    if (saved) onDone();
  }, [saved, onDone]);

  const save = () => {
    setError(null);
    if (errors.name || errors.slug || errors.role || errors.look) return;
    if (!dirty) return onDone();
    update.mutate(
      { id: node.id, changes },
      {
        onSuccess: () => setSaved(true),
        onError: (failure) => {
          const look = failure instanceof ApiError ? lookRefusal(failure.status, failure.message) : null;
          const field = failure instanceof ApiError ? refusedField(failure.status, failure.message) : null;
          if (look) setRefused({ ...refused, look });
          else if (field) setRefused({ ...refused, [field]: failure.message });
          else setError(failure.message);
        },
      },
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAwareScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: space.screen, paddingTop: space.screen + screenTop(insets.top), paddingBottom: 24, gap: 16 }} keyboardShouldPersistTaps="handled" bottomOffset={100}>
        <SheetTitle title="Edit node" size="medium" onClose={onDone} />
        <NodeBasicsFields
          name={form.name}
          slug={form.slug}
          role={form.role}
          look={form.look}
          onName={(name) => {
            setForm({ ...form, name });
            setRefused({ ...refused, name: undefined });
          }}
          onSlug={(slug) => {
            setForm({ ...form, slug });
            setRefused({ ...refused, slug: undefined });
          }}
          onRole={(role) => setForm({ ...form, role })}
          onLook={(look) => {
            setForm({ ...form, look });
            setRefused({ ...refused, look: undefined });
          }}
          errors={errors}
          slugFollowsName={false}
          roles={roles}
        />
        <InstructionsField value={form.charter} onChange={(charter) => setForm({ ...form, charter })} hint="It reads these with every message." autoFocus={focusInstructions} />
        <Field label="Chat model" hint="Included models use your monthly Ensemble credits. Your own API keys and AI plans on a paired computer are listed too.">
          <ModelField value={form.model} onChange={(model) => setForm({ ...form, model })} />
        </Field>
        <FormError text={error} />
      </KeyboardAwareScrollView>
      <KeyboardStickyView offset={{ opened: Math.max(insets.bottom, 12) }} style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12) + 12, backgroundColor: colors.bg }}>
        <PrimaryButton label="Save" busy={update.isPending} disabled={!dirty || Boolean(errors.name || errors.slug || errors.role || errors.look)} onPress={save} />
      </KeyboardStickyView>
    </View>
  );
}
