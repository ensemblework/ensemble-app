import { useMemo } from 'react';
import { Modal, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTurnRun, type ChangedFile, type Turn } from '@/api/hub/threads';
import { AppText } from '@/components/app-text';
import { GlassButton } from '@/components/glass-button';
import { shortPath, traceRows, type TraceRowView, type TraceStep } from '@/components/trace-model';
import { TraceSheet } from '@/components/trace-sheet';
import { colors, space } from '@/theme';

import { TerminalView } from './terminal';
import { changesWords, runTrace, type ChatItem } from './thread-model';

type TraceItem = Extract<ChatItem, { type: 'trace' }>;

/**
 * A trace row's sheet. A live run's row carries its steps; a finished turn's
 * row reads the turn's run when it opens (`GET /api/runs/:id`), and leaves
 * out what the answer under it already says.
 */
export function AgentTraceSheet({ item, visible, onClose }: { item: TraceItem | null; visible: boolean; onClose: () => void }) {
  const runId = item && !item.steps ? item.runId : null;
  const run = useTurnRun(runId, false);
  const rows = useMemo<TraceRowView[]>(() => {
    if (!item) return [];
    if (item.steps) return traceRows(item.steps);
    const steps: TraceStep[] = run.data ? runTrace(run.data, item.reply) : [];
    // The program's lines taken out of the answer, when the run did not keep them.
    const notes: TraceStep[] = steps.some((step) => step.type === 'note') ? [] : item.notes.map((text, index) => ({ type: 'note', key: `note-${index}`, text }));
    return traceRows([...notes, ...steps]);
  }, [item, run.data]);
  return (
    <TraceSheet
      visible={visible && item !== null}
      title={item?.label.text ?? ''}
      rows={rows}
      loading={Boolean(runId) && run.isPending}
      error={runId && run.isError ? (run.error instanceof Error ? run.error.message : 'Try again.') : null}
      onRetry={() => void run.refetch()}
      footer={item?.hint ?? null}
      onClose={onClose}
    />
  );
}

/** The files a turn changed, each with its folder and +/− counts. View only. */
export function ChangesSheet({ files, visible, onClose }: { files: readonly ChangedFile[] | null; visible: boolean; onClose: () => void }) {
  const rows = useMemo<TraceRowView[]>(
    () =>
      (files ?? []).map((file) => {
        const parts = file.path.split('/');
        const name = parts.pop() || file.path;
        const folder = parts.length ? shortPath(parts.join('/')) : null;
        return { type: 'tool', key: file.path, icon: 'document', title: name, detail: [folder, `+${file.added} −${file.removed}`].filter(Boolean).join(' · '), more: null, state: 'ok' };
      }),
    [files],
  );
  const words = files ? changesWords(files) : null;
  return (
    <TraceSheet
      visible={visible && files !== null}
      title={words?.text ?? ''}
      rows={rows}
      footer={words ? `+${words.added} −${words.removed} in all. To read the diff, open the thread on your computer or the web.` : null}
      onClose={onClose}
    />
  );
}

/**
 * The terminal, when Settings › Show terminal in threads is on: the agent's
 * output and one command at a time in the thread's folder, in a sheet over
 * the thread (opened from its ••• menu).
 */
export function TerminalSheet({ visible, turn, folder, deviceId, live, onClose }: { visible: boolean; turn: Turn | null; folder: string | null; deviceId: string | null; live: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible && turn !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {/* Android shows this full screen, edge to edge: start below the status bar. */}
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: process.env.EXPO_OS === 'android' ? insets.top : 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.md }}>
          <GlassButton icon="close" label="Close" onPress={onClose} />
          <AppText variant="headline" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
            Terminal
          </AppText>
          <View style={{ width: 44 }} />
        </View>
        {turn ? <TerminalView turn={turn} folder={folder} deviceId={deviceId ?? turn.deviceId} live={live} visible={visible} bottomInset={insets.bottom} /> : null}
      </View>
    </Modal>
  );
}
