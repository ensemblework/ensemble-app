import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useNodeDirectory } from '@/api/node/nodes';
import { handleProblem, nameProblem } from '@/api/node/nodes-handle';
import { ErrorState } from '@/components/error-state';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { colors, space } from '@/theme';

import { useCloseCreate, useNodeDraft } from './draft-store';
import { renameDraft, startDraft } from './node-draft';
import { NodeBasicsFields, type BasicsErrors } from './node-fields';
import { listedTemplates } from './node-templates';
import { PrimaryButton, SheetTitle } from './ui';

/**
 * Create node, step 2 (design/04-node/12-create-node-appearance.png): name,
 * handle, role and appearance with a live preview, then Continue.
 */
export function NodeLookScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const close = useCloseCreate();
  const directory = useNodeDirectory();
  const draft = useNodeDraft((state) => state.draft);
  const refused = useNodeDraft((state) => state.refused);
  const replace = useNodeDraft((state) => state.replace);
  const update = useNodeDraft((state) => state.update);
  const setRefused = useNodeDraft((state) => state.setRefused);
  const [tried, setTried] = useState(false);

  const nodes = directory.data?.nodes ?? [];
  const names = nodes.map((row) => row.name);
  const handles = nodes.map((row) => row.slug);
  const template = directory.data ? (listedTemplates(directory.data).find((row) => row.id === draft?.templateId) ?? null) : null;

  // Opened without a draft (a link, a reload): start from scratch.
  useEffect(() => {
    if (!draft && directory.data) replace(startDraft(null, { names: directory.data.nodes.map((row) => row.name), handles: directory.data.nodes.map((row) => row.slug) }));
  }, [draft, directory.data, replace]);

  if (!draft) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.screen, paddingTop: space.lg, gap: 16 }}>
        <SheetTitle title="New node" size="medium" onClose={close} />
        {directory.isError ? <ErrorState title="Couldn't load your nodes" onRetry={() => void directory.refetch()} /> : <LoadingSkeleton height={300} />}
      </View>
    );
  }

  const errors: BasicsErrors = {
    name: refused.name ?? (draft.name.trim() || tried ? nameProblem(draft.name, names) : null),
    slug: refused.slug ?? (draft.slug || tried ? handleProblem(draft.slug, new Set(handles)) : null),
    role: tried && !draft.role.trim() ? 'Give it a role.' : null,
    look: refused.look,
  };

  const next = () => {
    setTried(true);
    if (nameProblem(draft.name, names) || handleProblem(draft.slug, new Set(handles)) || !draft.role.trim() || refused.name || refused.slug || refused.look) return;
    router.push('/create/node-instructions');
  };

  return (
    <KeyboardAwareScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: space.lg, paddingBottom: insets.bottom + 24, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      bottomOffset={24}>
      <SheetTitle title="New node" size="medium" onClose={close} />
      <NodeBasicsFields
        name={draft.name}
        slug={draft.slug}
        role={draft.role}
        look={draft.look}
        onName={(name) => {
          replace(renameDraft(draft, name, template, handles));
          setRefused({ ...refused, name: undefined, ...(draft.edited.includes('slug') ? {} : { slug: undefined }) });
        }}
        onSlug={(slug) => {
          update({ slug }, 'slug');
          setRefused({ ...refused, slug: undefined });
        }}
        onRole={(role) => update({ role }, 'role')}
        onLook={(look) => {
          update({ look }, 'look');
          if (refused.look) setRefused({ ...refused, look: undefined });
        }}
        errors={errors}
        slugFollowsName={!draft.edited.includes('slug')}
        placeholders={{ name: template?.name, role: template?.role }}
        roles={directory.data?.roles}
      />
      <View style={{ marginTop: 12 }}>
        <PrimaryButton label="Continue" tone="dark" onPress={next} />
      </View>
    </KeyboardAwareScrollView>
  );
}
