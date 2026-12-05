import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MAX_ITEM_LABELS, cleanLabel, labelColor, labelTone, useCreateLabel, type BoardLabelList } from '@/api/hub/labels';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { Tag } from '@/components/tag';
import { colors, radius, space, type } from '@/theme';
import { haptics } from '@/utils/haptics';

import { tagTone } from './format';

type Props = {
  visible: boolean;
  /** The item's board's labels (`useItemLabels`). */
  list: BoardLabelList | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  value: string[];
  /** Saves at once, each tap (as the web's label picker). */
  onChange: (labels: string[]) => void;
  onClose: () => void;
};

type Row = { name: string; known: boolean };

/**
 * A page's or task's labels (the web's `LabelPicker`, `components/task/labels.tsx`): its board's
 * labels with a tick on the ones it has; typing filters them, and a name the board lacks can be
 * made there with the next free colour. A native page sheet: swipe down or Done closes it.
 */
export function LabelSheet({ visible, list, loading, failed, onRetry, value, onChange, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const create = useCreateLabel();
  const [draft, setDraft] = useState('');
  // The labels as the taps leave them, taken from the page when the sheet opens: taps before a
  // save comes back still add up, and a late answer never takes a tap back.
  const current = useRef(value);
  useEffect(() => {
    if (visible) current.current = value;
    // Only on opening: while open, the taps are the truth.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const close = () => {
    setDraft('');
    onClose();
  };

  const selected = new Set(value.map((name) => name.toLowerCase()));
  const full = value.length >= MAX_ITEM_LABELS;
  const needle = cleanLabel(draft).toLowerCase();

  const rows = useMemo((): Row[] => {
    const known = list?.labels ?? [];
    // Names the item has that its board does not (yet): shown so they can be removed.
    const unknown = value.filter((name) => !known.some((label) => label.name.toLowerCase() === name.toLowerCase())).map((name) => ({ name, known: false }));
    const all: Row[] = [...known.map((label) => ({ name: label.name, known: true })), ...unknown];
    if (!needle) return all;
    return all
      .filter((row) => row.name.toLowerCase().includes(needle))
      .sort((a, b) => Number(b.name.toLowerCase().startsWith(needle)) - Number(a.name.toLowerCase().startsWith(needle)));
  }, [list, value, needle]);
  const exact = needle && rows.some((row) => row.name.toLowerCase() === needle);
  const canCreate = Boolean(needle) && !exact && !full && Boolean(list);

  function toggle(name: string) {
    const has = current.current.some((each) => each.toLowerCase() === name.toLowerCase());
    if (!has && current.current.length >= MAX_ITEM_LABELS) return;
    haptics.select();
    const next = has ? current.current.filter((each) => each.toLowerCase() !== name.toLowerCase()) : [...current.current, name];
    current.current = next;
    onChange(next);
  }

  function createLabel() {
    const name = cleanLabel(draft);
    if (!name || !list) return;
    create.mutate(
      { board: list.board.id, name },
      {
        onSuccess: (label) => {
          setDraft('');
          if (!current.current.some((each) => each.toLowerCase() === label.name.toLowerCase())) toggle(label.name);
        },
        onError: (error) => Alert.alert("Couldn't make the label", error.message || 'Try again.'),
      },
    );
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      {/* Android shows this full screen, edge to edge: start below the status bar. */}
      <View style={{ flex: 1, backgroundColor: colors.sheet, paddingTop: process.env.EXPO_OS === 'android' ? insets.top : 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.screen, paddingTop: space.lg, paddingBottom: space.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="sheetName" accessibilityRole="header">
              Labels
            </AppText>
            {list ? (
              <AppText variant="caption" numberOfLines={1}>
                From {list.board.title}
              </AppText>
            ) : null}
          </View>
          <Pressable accessibilityRole="button" onPress={close} hitSlop={8} style={({ pressed }) => ({ height: 36, paddingHorizontal: 16, borderRadius: radius.capsule, justifyContent: 'center', backgroundColor: pressed ? colors.s3 : colors.s2 })}>
            <AppText variant="buttonSmall">Done</AppText>
          </Pressable>
        </View>
        <View style={{ paddingHorizontal: space.screen, paddingBottom: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 44, paddingHorizontal: space.md, borderRadius: radius.sm, borderCurve: 'continuous', backgroundColor: colors.s1 }}>
            <Icon name="search" size={16} color={colors.mu} />
            <TextInput
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={() => (canCreate ? createLabel() : rows[0] ? toggle(rows[0].name) : undefined)}
              placeholder={full ? 'At most 20 labels' : 'Find or make a label'}
              placeholderTextColor={colors.mu2}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              maxLength={60}
              accessibilityLabel="Find or make a label"
              style={[type.field, { flex: 1, padding: 0 }]}
            />
          </View>
        </View>
        {loading && !list ? (
          <ActivityIndicator color={colors.mu} style={{ marginTop: space.xxl }} />
        ) : failed && !list ? (
          <View style={{ alignItems: 'center', gap: space.md, marginTop: space.xxl }}>
            <AppText variant="callout">Couldn&apos;t load the labels.</AppText>
            <Pressable accessibilityRole="button" onPress={onRetry} style={{ height: 36, paddingHorizontal: 16, borderRadius: radius.capsule, justifyContent: 'center', backgroundColor: colors.s2 }}>
              <AppText variant="buttonSmall">Try again</AppText>
            </Pressable>
          </View>
        ) : (
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingHorizontal: space.screen, paddingBottom: insets.bottom + space.xxl }}>
            {canCreate ? (
              <Pressable
                accessibilityRole="button"
                disabled={create.isPending}
                onPress={createLabel}
                style={({ pressed }) => ({ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.md, opacity: pressed || create.isPending ? 0.6 : 1 })}>
                <Icon name="add" size={18} color={colors.blue} />
                <AppText variant="listLabel" style={{ flex: 1, color: colors.blue }} numberOfLines={1}>
                  {create.isPending ? 'Making it…' : `Make “${cleanLabel(draft)}”`}
                </AppText>
                <View>
                  <Tag label={cleanLabel(draft)} tone={tagTone(labelTone(cleanLabel(draft)))} />
                </View>
              </Pressable>
            ) : null}
            {rows.length === 0 && !canCreate ? (
              <AppText variant="note" style={{ paddingVertical: space.lg }}>
                {needle ? 'No label with that name.' : 'This board has no labels yet. Type a name to make one.'}
              </AppText>
            ) : null}
            {rows.map((row, index) => {
              const on = selected.has(row.name.toLowerCase());
              const blocked = !on && full;
              return (
                <Pressable
                  key={row.name}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on, disabled: blocked }}
                  accessibilityLabel={row.name}
                  disabled={blocked}
                  onPress={() => toggle(row.name)}
                  style={({ pressed }) => ({
                    minHeight: 52,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space.md,
                    borderTopWidth: index === 0 && !canCreate ? 0 : 1,
                    borderTopColor: colors.line,
                    opacity: blocked ? 0.4 : pressed ? 0.6 : 1,
                  })}>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                    <Tag label={row.name} tone={tagTone(labelColor(row.name, list?.labels))} />
                    {!row.known ? <AppText variant="caption">Not on this board</AppText> : null}
                  </View>
                  {on ? <Icon name="check" size={18} color={colors.blue} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}
