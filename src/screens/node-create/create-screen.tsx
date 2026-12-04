import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useNodeDirectory } from '@/api/node/nodes';
import { ErrorState } from '@/components/error-state';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { colors, space } from '@/theme';

import { CrewForm } from './crew-form';
import { useCloseCreate, useNodeDraft } from './draft-store';
import { NodeTemplates } from './node-templates';
import { PillSwitch, SheetTitle } from './ui';

type Kind = 'node' | 'crew';

const KINDS = [
  { value: 'node', label: 'Node', icon: 'sparkle' },
  { value: 'crew', label: 'Crew', icon: 'group' },
] as const;

/**
 * Create (modal): Node or Crew. Room is out of v1.
 * Node: design/04-node/11-create-node-templates.png, then the two steps.
 * Crew: 21 to 24 (the whole form on this screen, with a sticky Create crew).
 */
export function CreateScreen({ initialKind = 'node' }: { initialKind?: Kind }) {
  const directory = useNodeDirectory();
  const [kind, setKind] = useState<Kind>(initialKind);
  const clearDraft = useNodeDraft((state) => state.clear);
  const close = useCloseCreate();

  // A new Create starts clean; a draft from an earlier, closed Create is dropped.
  useEffect(() => {
    clearDraft();
  }, [clearDraft]);

  const header = (
    <View style={{ gap: 14 }}>
      <SheetTitle title="Create" onClose={close} />
      <PillSwitch label="What to create" options={KINDS} value={kind} onChange={setKind} />
    </View>
  );

  if (!directory.data) {
    return (
      <Shell>
        {header}
        {directory.isError ? (
          <View style={{ paddingTop: 48 }}>
            <ErrorState title="Couldn't load templates" onRetry={() => void directory.refetch()} />
          </View>
        ) : (
          <CreateLoading />
        )}
      </Shell>
    );
  }

  // Both stay mounted, so switching Node and Crew keeps what was typed in the crew form.
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1, display: kind === 'node' ? 'flex' : 'none' }}>
        <Shell>
          {header}
          <NodeTemplates directory={directory.data} />
        </Shell>
      </View>
      <View style={{ flex: 1, display: kind === 'crew' ? 'flex' : 'none' }}>
        <CrewForm directory={directory.data} header={header} />
      </View>
    </View>
  );
}

/** The scrolling sheet body the Node tab and the loading state share. */
function Shell({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: space.lg, paddingBottom: insets.bottom + 32, gap: 14 }}
      keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

function CreateLoading() {
  return (
    <View style={{ gap: 10, marginTop: 6 }}>
      <LoadingSkeleton height={60} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <View key={key} style={{ width: '48%' }}>
            <LoadingSkeleton height={56} radius={18} />
          </View>
        ))}
      </View>
    </View>
  );
}
