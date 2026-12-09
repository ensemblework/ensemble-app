import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { useCreateNode, useNodeDirectory } from '@/api/node/nodes';
import { refusedField } from '@/api/node/nodes-handle';
import { lookRefusal, serverLook } from '@/api/node/nodes-look';
import { AppText } from '@/components/app-text';
import { openInTab } from '@/components/split-view';
import { colors, space } from '@/theme';

import { useCloseCreate, useNodeDraft } from './draft-store';
import { ModelField } from './model-field';
import { InstructionsField, INSTRUCTIONS_HINT } from './node-fields';
import { listedTemplates } from './node-templates';
import { FaceSlot, Field, FormError, PrimaryButton, SheetTitle } from './ui';

/**
 * Create node, step 3 (design/04-node/13-create-node-instructions.png):
 * instructions and chat model, then Create node, which opens the new
 * node's direct chat. A refused name or handle goes back to step 2 with the
 * server's words under the field; anything else stays here, input kept.
 */
export function NodeInstructionsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const close = useCloseCreate();
  const directory = useNodeDirectory();
  const draft = useNodeDraft((state) => state.draft);
  const update = useNodeDraft((state) => state.update);
  const setRefused = useNodeDraft((state) => state.setRefused);
  const create = useCreateNode();
  const [error, setError] = useState<string | null>(null);

  if (!draft) {
    // Nothing to make (opened directly): back to the start of Create.
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.screen, paddingTop: space.lg, gap: 16 }}>
        <SheetTitle title="New node" size="medium" onClose={close} />
        <AppText variant="callout">Start from a template or from scratch first.</AppText>
        <PrimaryButton label="Choose a template" tone="dark" onPress={() => router.dismissTo('/create')} />
      </View>
    );
  }

  const template = directory.data ? listedTemplates(directory.data).find((row) => row.id === draft.templateId) : undefined;
  const subtitle = [draft.slug ? `@${draft.slug}` : null, draft.role.trim() || null].filter(Boolean).join(' · ');

  const submit = () => {
    setError(null);
    create.mutate(
      {
        ...(draft.templateId ? { templateId: draft.templateId } : {}),
        name: draft.name.trim(),
        slug: draft.slug,
        role: draft.role.trim(),
        charter: draft.charter,
        avatar: serverLook(draft.look),
        provider: draft.model.provider,
        model: draft.model.model,
      },
      {
        onSuccess: ({ roomId }) => {
          // Close Create (pop back to the tabs under it) and open the new
          // node's chat in the Node stack. `navigate` would push a second copy
          // of the tabs over Create instead. The draft is dropped when Create
          // opens next, so this screen never redraws without it.
          const href = { pathname: '/node/[roomId]', params: { roomId } } as const;
          openInTab(href, () => router.dismissTo(href));
        },
        onError: (failure) => {
          // A refused look: back to the picker, everything kept.
          const look = failure instanceof ApiError ? lookRefusal(failure.status, failure.message) : null;
          if (look) {
            setRefused({ look });
            router.back();
            return;
          }
          const field = failure instanceof ApiError ? refusedField(failure.status, failure.message) : null;
          if (field) {
            setRefused({ [field]: failure.message });
            router.back();
            return;
          }
          setError(failure instanceof Error ? failure.message : "Couldn't create the node. Try again.");
        },
      },
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: space.lg, paddingBottom: 24, gap: 16 }}
        keyboardShouldPersistTaps="handled"
        bottomOffset={100}>
        <SheetTitle title="New node" size="medium" onClose={close} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <FaceSlot look={draft.look} box={42} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="headline" style={{ fontWeight: '700' }} numberOfLines={1}>
              {draft.name.trim() || 'New node'}
            </AppText>
            {subtitle ? (
              <AppText variant="meta" numberOfLines={1}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
        </View>
        <InstructionsField
          value={draft.charter}
          onChange={(charter) => update({ charter }, 'charter')}
          hint={template ? `From the ${template.name} template. ${INSTRUCTIONS_HINT}` : INSTRUCTIONS_HINT}
        />
        <Field label="Chat model" hint="Included models use your monthly Ensemble credits. Your own API keys and AI plans on a paired computer are listed too.">
          <ModelField value={draft.model} onChange={(model) => update({ model })} />
        </Field>
        <FormError text={error} />
      </KeyboardAwareScrollView>
      <KeyboardStickyView offset={{ opened: Math.max(insets.bottom, 12) + 10 }} style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12) + 22, backgroundColor: colors.bg }}>
        <PrimaryButton label="Create node" busy={create.isPending} onPress={submit} />
      </KeyboardStickyView>
    </View>
  );
}
