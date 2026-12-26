import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { useCreateCrew } from '@/api/node/crews';
import { DEFAULT_CREW_NODES, MAX_NODES, refreshDirectory, useCreateNode, type NodeDirectory, type NodeInfo, type NodeTemplate } from '@/api/node/nodes';
import { CREW_TITLE_MAX, NAME_MAX, titleTaken } from '@/api/node/nodes-handle';
import { lookRefusal, serverLook } from '@/api/node/nodes-look';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { SheetModal, useSheetModalInsets } from '@/components/sheet-modal';
import { openInTab } from '@/components/split-view';
import { colors, radius, space, type as typeScale } from '@/theme';

import { addRow, crewDraft, handleProblems, leadNodeId, nameProblems, pickLead, renameRow, type DraftNode, type LeadPick } from './crew-draft';
import { listedTemplates } from './node-templates';
import { Checkbox, CreateIntro, FaceSlot, Field, FormError, LeadBadge, PillButton, PrimaryButton, SheetTitle, TextField } from './ui';

/** Titles of the crews and rooms the person made: a new one must differ (case ignored). */
function myTitles(directory: NodeDirectory): string[] {
  return directory.rooms.filter((room) => (room.kind === 'crew' || room.kind === 'room') && room.createdBy === directory.me.id).map((room) => room.title ?? '');
}

/**
 * Create › Crew (designs 21 to 24): a name, a suggestion or nothing, new
 * nodes (blank or from a template), the person's own nodes, and a sticky
 * Create crew. New nodes are made first, one by one (each keeps its id, so a
 * retry after a failure does not make it twice); then the crew; then its chat
 * opens. Everything typed stays when something fails.
 */
export function CrewForm({ directory, header }: { directory: NodeDirectory; header: ReactNode }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  // The bootstrap is refreshed once after the crew, not after each new node.
  const createNode = useCreateNode({ refresh: false });
  const createCrew = useCreateCrew();
  const templates = listedTemplates(directory);
  const crewTemplates = directory.templates?.crews ?? [];
  const crewMax = directory.limits?.crewNodes ?? DEFAULT_CREW_NODES;

  const [title, setTitle] = useState('');
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [rows, setRows] = useState<DraftNode[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [lead, setLead] = useState<LeadPick | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [titleError, setTitleError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [choosing, setChoosing] = useState(false);

  const createdIds = new Set(rows.flatMap((row) => (row.createdId ? [row.createdId] : [])));
  const existing = directory.nodes.filter((node) => !createdIds.has(node.id));
  const existingNames = existing.map((node) => node.name);
  const existingHandles = existing.map((node) => node.slug);
  const problems = nameProblems(rows, existingNames);
  const slugProblems = handleProblems(rows, existingHandles);
  const total = rows.length + picked.length;
  const leadNow = pickLead(lead, rows, picked);
  const titleClash = title.trim() && titleTaken(title, myTitles(directory)) ? `You already have a crew or room called “${title.trim()}”. Pick another name.` : null;
  const newCount = rows.filter((row) => !row.createdId).length;
  const roomForNodes = Math.max(0, MAX_NODES - directory.nodes.length);
  const ready = Boolean(title.trim()) && total > 0 && !Object.keys(problems).length && !Object.keys(slugProblems).length && !titleClash && total <= crewMax && newCount <= roomForNodes;

  const clearRowError = (key: string) =>
    setRowErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });

  const suggest = (id: string | null) => {
    setSuggestion(id);
    setRowErrors({});
    const crew = crewTemplates.find((row) => row.id === id);
    if (!crew) {
      setRows([]);
      setLead(null);
      return;
    }
    const draft = crewDraft(crew, templates, { names: directory.nodes.map((node) => node.name), handles: directory.nodes.map((node) => node.slug) });
    setRows(draft.rows);
    setLead(draft.lead);
    // The crew takes the suggestion's name unless the person typed their own.
    if (!title.trim() || crewTemplates.some((row) => title.trim() === row.title)) setTitle(crew.title);
  };

  const add = (template: NodeTemplate | undefined) => {
    setRows((current) => addRow(current, template, { names: directory.nodes.map((node) => node.name), handles: directory.nodes.map((node) => node.slug) }));
  };

  const toggle = (node: NodeInfo) => {
    setPicked((current) => (current.includes(node.id) ? current.filter((id) => id !== node.id) : [...current, node.id]));
  };

  const submit = async () => {
    setError(null);
    setTitleError(null);
    setBusy(true);
    const made = new Map(rows.flatMap((row) => (row.createdId ? [[row.key, row.createdId] as const] : [])));
    for (const row of rows) {
      if (row.createdId) continue;
      try {
        const { node } = await createNode.mutateAsync({
          ...(row.templateId ? { templateId: row.templateId } : {}),
          name: row.name.trim(),
          slug: row.slug,
          role: row.role.trim() || 'assistant',
          charter: row.charter,
          avatar: serverLook(row.look),
        });
        made.set(row.key, node.id);
        setRows((current) => current.map((item) => (item.key === row.key ? { ...item, createdId: node.id } : item)));
      } catch (failure) {
        if (made.size) void refreshDirectory(queryClient);
        const look = failure instanceof ApiError ? lookRefusal(failure.status, failure.message) : null;
        setRowErrors((current) => ({ ...current, [row.key]: look ?? (failure instanceof Error ? failure.message : "Couldn't make this node.") }));
        setBusy(false);
        return;
      }
    }
    const nodeIds = [...picked, ...rows.map((row) => made.get(row.key)!)];
    const leadId = leadNodeId(leadNow, made);
    try {
      const room = await createCrew.mutateAsync({ title: title.trim(), nodeIds, ...(leadId ? { leadNodeId: leadId } : {}) });
      if (!room) throw new Error("Couldn't create the crew. Try again.");
      // Close Create and open the crew's chat (see the note in node-instructions-screen).
      const href = { pathname: '/node/[roomId]', params: { roomId: room.id } } as const;
      openInTab(href, () => router.dismissTo(href));
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) setTitleError(failure.message);
      else setError(failure instanceof Error ? failure.message : "Couldn't create the crew. Try again.");
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: space.lg, paddingBottom: 24, gap: 14 }}
        keyboardShouldPersistTaps="handled"
        bottomOffset={130}>
        {header}
        <CreateIntro text="A crew is you and nodes you pick: one lead plans and hands out the work. Start from a suggestion or from scratch, rename anything, and bring nodes you already have." />

        <Field label="Crew name" error={titleError ?? titleClash}>
          <TextField
            accessibilityLabel="Crew name"
            value={title}
            onChangeText={(value) => {
              setTitle(value);
              setTitleError(null);
            }}
            placeholder="Software team"
            maxLength={CREW_TITLE_MAX}
            invalid={Boolean(titleError ?? titleClash)}
          />
        </Field>

        <Field label="Start from a suggestion">
          <View accessibilityRole="radiogroup" accessibilityLabel="Suggestions" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {crewTemplates.map((crew) => (
              <SuggestionChip key={crew.id} label={crew.title} hint={crew.summary} selected={suggestion === crew.id} onPress={() => suggest(crew.id)}>
                <MiniCluster looks={crew.nodes.map((id) => templates.find((row) => row.id === id)?.avatar ?? {})} />
              </SuggestionChip>
            ))}
            <SuggestionChip label="Start empty" selected={suggestion === null} onPress={() => suggest(null)} />
          </View>
        </Field>

        <Field label={rows.length ? `New nodes (${rows.length})` : 'New nodes'} trailing={<AppText variant="caption" style={{ color: colors.mu2 }}>Each gets its own direct chat too.</AppText>}>
          {rows.length ? (
            <View style={{ gap: 8 }}>
              {rows.map((row) => (
                <NewNodeRow
                  key={row.key}
                  row={row}
                  isLead={leadNow === `new:${row.key}`}
                  problem={rowErrors[row.key] ?? problems[row.key] ?? slugProblems[row.key] ?? null}
                  onName={(name) => {
                    setRows((current) => renameRow(current, row.key, name, existingHandles, templates));
                    clearRowError(row.key);
                  }}
                  onLead={() => setLead(`new:${row.key}`)}
                  onRemove={() => setRows((current) => current.filter((item) => item.key !== row.key))}
                />
              ))}
            </View>
          ) : (
            <AppText variant="rowPreview" style={{ lineHeight: 20 }}>
              None. Add one, pick a suggestion, or bring only nodes you already have.
            </AppText>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
            <PillButton label="Add a node" icon="add" onPress={() => add(undefined)} disabled={total >= crewMax} />
            <PillButton label="Add from a template…" trailingIcon="chevronDown" onPress={() => setChoosing(true)} disabled={total >= crewMax} />
          </View>
        </Field>

        <Field label="Your nodes">
          {existing.length ? (
            <View style={{ gap: 8 }}>
              {existing.map((node) => {
                const on = picked.includes(node.id);
                return <PickRow key={node.id} node={node} selected={on} isLead={on && leadNow === `node:${node.id}`} onToggle={() => toggle(node)} onLead={() => setLead(`node:${node.id}`)} disabled={!on && total >= crewMax} />;
              })}
            </View>
          ) : (
            <AppText variant="rowPreview">You have no nodes yet: the new ones above are made first.</AppText>
          )}
        </Field>

        <FormError text={error} />
      </KeyboardAwareScrollView>

      <KeyboardStickyView offset={{ opened: Math.max(insets.bottom, 12) + 8 }} style={{ paddingHorizontal: space.screen, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12) + 20, gap: 8, backgroundColor: colors.bg }}>
        <PrimaryButton label="Create crew" busy={busy} disabled={!ready} onPress={() => void submit()} />
        <AppText variant="caption" style={{ color: colors.mu2 }}>
          {`A crew holds up to ${crewMax} nodes; an account has up to ${MAX_NODES} nodes (${roomForNodes} more).`}
          {newCount > roomForNodes ? ' Remove some new nodes, or use ones you have.' : ''}
        </AppText>
      </KeyboardStickyView>

      <TemplateSheet
        visible={choosing}
        templates={templates}
        onClose={() => setChoosing(false)}
        onPick={(template) => {
          setChoosing(false);
          add(template);
        }}
      />
    </View>
  );
}

function SuggestionChip({ label, hint, selected, onPress, children }: { label: string; hint?: string; selected: boolean; onPress: () => void; children?: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: selected }}
      hitSlop={{ top: 2, bottom: 2 }}
      onPress={onPress}
      style={({ pressed }) => ({
        height: 40,
        paddingLeft: children ? 8 : 14,
        paddingRight: 14,
        borderRadius: radius.capsule,
        backgroundColor: selected || pressed ? colors.segmentOn : colors.s1,
        borderWidth: 1,
        borderColor: colors.line,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
      })}>
      {children}
      <AppText variant="property" style={{ color: colors.tx, fontWeight: '600' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** A crew suggestion's faces, overlapping in a row (`.cl` 18 pt, 9 pt apart). */
function MiniCluster({ looks }: { looks: NodeInfo['avatar'][] }) {
  return (
    <View style={{ width: 18 + 9 * Math.max(0, looks.length - 1), height: 18 }}>
      {looks.map((look, index) => (
        <View key={index} style={{ position: 'absolute', left: index * 9, top: 0 }}>
          <FaceSlot look={look} box={18} />
        </View>
      ))}
    </View>
  );
}

/** One new node of the crew: its face, name (its handle follows), role, lead and remove. */
function NewNodeRow({ row, isLead, problem, onName, onLead, onRemove }: { row: DraftNode; isLead: boolean; problem: string | null; onName: (name: string) => void; onLead: () => void; onRemove: () => void }) {
  const made = Boolean(row.createdId);
  const label = row.name.trim() || 'New node';
  return (
    <View style={[rowCard, { gap: 6, paddingVertical: 10 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <FaceSlot look={row.look} box={36} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <TextInput
            accessibilityLabel={`${label}: name`}
            value={row.name}
            editable={!made}
            onChangeText={onName}
            maxLength={NAME_MAX}
            placeholder="Name"
            placeholderTextColor={colors.mu2}
            selectionColor={colors.tx2}
            keyboardAppearance="dark"
            style={[typeScale.capsuleTitle, { fontWeight: '700', paddingVertical: 2 }]}
          />
          <AppText variant="meta" numberOfLines={1}>
            {[row.slug ? `@${row.slug}` : null, row.role || null].filter(Boolean).join(' · ')}
          </AppText>
        </View>
        {made ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name="check" size={14} color={colors.green} />
            <AppText variant="meta" style={{ color: colors.green }}>
              Made
            </AppText>
          </View>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${label}`} hitSlop={10} onPress={onRemove} style={{ padding: 4 }}>
            <Icon name="close" size={16} color={colors.mu} />
          </Pressable>
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 48 }}>
        <LeadControl isLead={isLead} name={label} onLead={onLead} />
      </View>
      {problem ? (
        <AppText variant="caption" accessibilityRole="alert" style={{ color: colors.red, paddingLeft: 48 }}>
          {problem}
        </AppText>
      ) : null}
    </View>
  );
}

/** One of the person's nodes in the multi-select (design 22): checkbox, face, bold name, mono handle, role. */
function PickRow({ node, selected, isLead, onToggle, onLead, disabled }: { node: NodeInfo; selected: boolean; isLead: boolean; onToggle: () => void; onLead: () => void; disabled: boolean }) {
  return (
    <View style={[rowCard, { flexDirection: 'row', alignItems: 'center', gap: 12, opacity: disabled ? 0.5 : 1 }]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`${node.name}, @${node.slug}${node.role ? `, ${node.role}` : ''}`}
        accessibilityState={{ checked: selected, disabled }}
        disabled={disabled}
        onPress={onToggle}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
        <Checkbox checked={selected} />
        <FaceSlot look={node.avatar} box={36} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 }}>
            <AppText variant="capsuleTitle" style={{ fontWeight: '700' }}>
              {node.name}
            </AppText>
            <AppText variant="code" style={{ color: colors.mu, lineHeight: 18 }}>
              @{node.slug}
            </AppText>
          </View>
          {node.role ? (
            <AppText variant="meta" numberOfLines={1}>
              {node.role}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      {selected ? <LeadControl isLead={isLead} name={node.name} onLead={onLead} /> : null}
    </View>
  );
}

/** The lead's gold badge, or a small "Make lead" on the others. */
function LeadControl({ isLead, name, onLead }: { isLead: boolean; name: string; onLead: () => void }) {
  if (isLead) return <LeadBadge />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Make ${name} the lead`} hitSlop={10} onPress={onLead} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 }}>
      <Icon name="crown" size={13} color={colors.mu} />
      <AppText variant="meta">Make lead</AppText>
    </Pressable>
  );
}

/** "Add from a template" (design 24): the role templates as a sheet over Create. */
function TemplateSheet({ visible, templates, onClose, onPick }: { visible: boolean; templates: NodeTemplate[]; onClose: () => void; onPick: (template: NodeTemplate) => void }) {
  const insets = useSheetModalInsets();
  return (
    <SheetModal visible={visible} onRequestClose={onClose} background={colors.s1}>
      {/* Android shows this full screen, edge to edge: start below the status bar. */}
      <View style={{ flex: 1, backgroundColor: colors.s1, paddingTop: process.env.EXPO_OS === 'android' ? insets.top : 0 }}>
        <View style={{ paddingHorizontal: space.screen, paddingTop: 18, paddingBottom: 10 }}>
          <SheetTitle title="Add from a template" size="small" onClose={onClose} />
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
          {templates.map((template) => (
            <Pressable
              key={template.id}
              accessibilityRole="button"
              accessibilityLabel={template.name}
              accessibilityHint={template.summary}
              onPress={() => onPick(template)}
              style={({ pressed }) => ({
                minHeight: 52,
                paddingHorizontal: 16,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                borderTopWidth: 1,
                borderTopColor: colors.line,
                backgroundColor: pressed ? colors.s2 : 'transparent',
              })}>
              <FaceSlot look={template.avatar} box={30} />
              <AppText variant="body" style={{ fontWeight: '600' }}>
                {template.name}
              </AppText>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </SheetModal>
  );
}

const rowCard = {
  minHeight: 64,
  paddingHorizontal: 12,
  paddingVertical: 8,
  borderWidth: 1,
  borderColor: colors.line,
  borderRadius: radius.lg,
  borderCurve: 'continuous' as const,
  backgroundColor: colors.s1,
};
