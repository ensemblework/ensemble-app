import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import type { NodeDirectory, NodeTemplate } from '@/api/node/nodes';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius } from '@/theme';

import { useNodeDraft } from './draft-store';
import { pickTemplate } from './node-draft';
import { CreateIntro, FaceSlot } from './ui';

/** The templates a person can pick from (Ensemble keeps retired ones resolvable but hidden). */
export function listedTemplates(directory: NodeDirectory): NodeTemplate[] {
  return (directory.templates?.nodes ?? []).filter((row) => !row.hidden);
}

/** Create › Node: Start from scratch and the role templates, two a row (design 11). */
export function NodeTemplates({ directory }: { directory: NodeDirectory }) {
  const router = useRouter();
  const draft = useNodeDraft((state) => state.draft);
  const replace = useNodeDraft((state) => state.replace);
  const templates = listedTemplates(directory);
  const existing = { names: directory.nodes.map((row) => row.name), handles: directory.nodes.map((row) => row.slug) };
  const chosen = draft ? draft.templateId : null;

  const pick = (template: NodeTemplate | null) => {
    replace(pickTemplate(draft, template, existing));
    router.push('/create/node-look');
  };

  return (
    <>
      <CreateIntro text="A node is a teammate with a role and instructions. Start from scratch or from a template; you can change everything later. Every node gets its own direct chat." />
      <View accessibilityRole="radiogroup" accessibilityLabel="Start from" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 2 }}>
        <TemplateCard label="Start from scratch" hint="Name it, give it a role and write its instructions yourself." selected={chosen === null} onPress={() => pick(null)}>
          <View style={{ width: 30, height: 30, borderRadius: radius.capsule, backgroundColor: colors.inlineChip, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="add" size={16} />
          </View>
        </TemplateCard>
        {templates.map((template) => (
          <TemplateCard key={template.id} label={template.name} hint={template.summary} selected={chosen === template.id} onPress={() => pick(template)}>
            <FaceSlot look={template.avatar} box={30} />
          </TemplateCard>
        ))}
      </View>
    </>
  );
}

function TemplateCard({ label, hint, selected, onPress, children }: { label: string; hint?: string; selected: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        width: '48.5%',
        minHeight: 56,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: radius.lg,
        borderCurve: 'continuous',
        backgroundColor: pressed || selected ? colors.segmentOn : colors.s1,
        borderWidth: 1,
        borderColor: colors.line,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      })}>
      {children}
      <AppText variant="callout" style={{ flex: 1, color: colors.tx, fontWeight: '600' }} numberOfLines={2}>
        {label}
      </AppText>
    </Pressable>
  );
}
