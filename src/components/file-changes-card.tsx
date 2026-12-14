import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useDevices } from '@/api/hub/devices';
import type { NodeMessage } from '@/api/node/messages-schema';
import { AppText } from '@/components/app-text';
import { CodeView } from '@/components/code-view';
import { Icon } from '@/components/icon';
import { colors, radius } from '@/theme';
import { haptics } from '@/utils/haptics';

/** One file a turn changed, as the card lists it. `added` / `removed`: line counts, when the computer reports them. */
export type ChangedFile = { key: string; path: string; name: string; folder: string; change: 'edited' | 'created' | 'deleted'; added: number | null; removed: number | null; diff: string | null };

const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null);

/**
 * The files a node's turn changed on your computer (`kind: files`, `data.sources`: path, folder, deleted; line
 * counts, `created` and a unified `diff` when the computer sends them). Pure, tested in `file-changes-card.test.ts`.
 */
export function changedFiles(data: Record<string, unknown>): ChangedFile[] {
  const raw = data.sources;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((row: unknown, index) => {
    if (!row || typeof row !== 'object') return [];
    const file = row as Record<string, unknown>;
    if (typeof file.path !== 'string' || !file.path) return [];
    const parts = file.path.split(/[\\/]/).filter(Boolean);
    const name = parts.at(-1) ?? file.path;
    const inPath = parts.slice(0, -1).join('/');
    const folder = inPath || (typeof file.folder === 'string' ? file.folder : '');
    const change = file.deleted === true ? 'deleted' : file.created === true || file.status === 'created' || file.status === 'added' ? 'created' : 'edited';
    const diff = typeof file.diff === 'string' && file.diff.trim() ? file.diff : null;
    return [{ key: typeof file.fileId === 'string' ? file.fileId : `${index}:${file.path}`, path: file.path, name, folder, change, added: num(file.added), removed: num(file.removed), diff }];
  });
}

/** The card's header: "3 files changed", and the lines added and removed when any file says. */
export function changesSummary(files: readonly ChangedFile[]): { title: string; added: number | null; removed: number | null } {
  const counted = files.filter((file) => file.added !== null || file.removed !== null);
  const added = counted.length ? counted.reduce((sum, file) => sum + (file.added ?? 0), 0) : null;
  const removed = counted.length ? counted.reduce((sum, file) => sum + (file.removed ?? 0), 0) : null;
  return { title: `${files.length} ${files.length === 1 ? 'file' : 'files'} changed`, added, removed };
}

const SHOWN = 6;

/**
 * File changes (DESIGN_SPEC §6.4): what a node's turn edited, created or deleted on your computer, in one card
 * after its reply. "3 files changed", "+12 −4" when known, the computer; then each file (its mark, name, folder,
 * New or Deleted, its counts), six at first. A file whose change came with its diff opens it under its row; the
 * others are plain rows (nothing to open: the originals stay on the computer). View only (product rule 1).
 */
export function FileChangesCard({ message }: { message: Pick<NodeMessage, 'data'> }) {
  const [all, setAll] = useState(false);
  const devices = useDevices();
  const files = changedFiles(message.data);
  if (!files.length) return null;
  const summary = changesSummary(files);
  const deviceId = typeof message.data.deviceId === 'string' ? message.data.deviceId : null;
  const computer = deviceId ? devices.data?.find((device) => device.id === deviceId)?.name : undefined;
  const shown = all ? files : files.slice(0, SHOWN);
  return (
    <View
      accessibilityLabel={`${summary.title}${computer ? ` on ${computer}` : ''}`}
      style={{ alignSelf: 'stretch', borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 14 }}>
        <AppText variant="caption" style={{ fontSize: 13, fontWeight: '500', color: colors.tx }}>
          {summary.title}
        </AppText>
        <Counts added={summary.added} removed={summary.removed} />
        <View style={{ flex: 1 }} />
        {computer ? (
          <AppText variant="time" numberOfLines={1} style={{ flexShrink: 1 }}>
            {`on ${computer}`}
          </AppText>
        ) : null}
      </View>
      {shown.map((file) => (
        <FileRow key={file.key} file={file} />
      ))}
      {files.length > shown.length ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptics.tap();
            setAll(true);
          }}
          style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
          <AppText variant="caption" style={{ fontSize: 13, color: colors.mu }}>{`Show all ${files.length} files`}</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

function FileRow({ file }: { file: ChangedFile }) {
  const [open, setOpen] = useState(false);
  const deleted = file.change === 'deleted';
  const word = file.change === 'created' ? 'New' : deleted ? 'Deleted' : null;
  const label = [file.name, word, file.folder ? `in ${file.folder}` : null, file.added !== null ? `${file.added} added` : null, file.removed !== null ? `${file.removed} removed` : null].filter(Boolean).join(', ');
  const row = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 48, paddingHorizontal: 14, paddingVertical: 6 };
  if (file.diff) {
    return (
      <View style={{ borderTopWidth: 1, borderTopColor: colors.line }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ expanded: open }}
          accessibilityHint={open ? 'Hides its changes' : 'Shows its changes'}
          onPress={() => {
            haptics.tap();
            setOpen((value) => !value);
          }}
          style={({ pressed }) => ({ ...row, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
          <RowBody file={file} word={word} />
          <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
            <Icon name="chevronRight" size={14} />
          </View>
        </Pressable>
        {open ? (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.line }}>
            <CodeView code={file.diff} language="diff" lineNumbers={false} overflow="scroll" />
          </View>
        ) : null}
      </View>
    );
  }
  return (
    <View accessible accessibilityLabel={label} style={{ ...row, borderTopWidth: 1, borderTopColor: colors.line }}>
      <RowBody file={file} word={word} />
    </View>
  );
}

function RowBody({ file, word }: { file: ChangedFile; word: string | null }) {
  const deleted = file.change === 'deleted';
  return (
    <>
      <Icon name={file.change === 'created' ? 'fileCreated' : deleted ? 'fileDeleted' : 'fileEdited'} size={16} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <AppText variant="callout" numberOfLines={1} style={{ flexShrink: 1, fontSize: 13.5, fontWeight: '500', color: deleted ? colors.mu : colors.tx, textDecorationLine: deleted ? 'line-through' : 'none' }}>
            {file.name}
          </AppText>
          {word ? <AppText variant="time" style={{ fontSize: 11 }}>{word}</AppText> : null}
        </View>
        {file.folder ? (
          // A long folder is cut at its start: the end says where it is.
          <AppText variant="time" numberOfLines={1} ellipsizeMode="head" style={{ fontSize: 12 }}>
            {file.folder}
          </AppText>
        ) : null}
      </View>
      <Counts added={file.added} removed={file.removed} />
    </>
  );
}

/** "+12 −4" in mono, green and red; nothing when the computer did not count. */
function Counts({ added, removed }: { added: number | null; removed: number | null }) {
  if (added === null && removed === null) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 6 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <AppText variant="code" style={{ fontSize: 11.5, lineHeight: 16, color: colors.green, fontVariant: ['tabular-nums'] }}>{`+${added ?? 0}`}</AppText>
      <AppText variant="code" style={{ fontSize: 11.5, lineHeight: 16, color: colors.red, fontVariant: ['tabular-nums'] }}>{`−${removed ?? 0}`}</AppText>
    </View>
  );
}
