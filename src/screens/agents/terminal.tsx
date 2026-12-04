import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';

import { killTerminalCommand, startTerminalCommand, terminalOutput } from '@/api/hub/code';
import { useTurnLog, type Turn } from '@/api/hub/threads';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space, type } from '@/theme';

import { folderName } from './thread-model';

/**
 * The thread's terminal (design/02-agents/06-thread-terminal-advanced.png),
 * shown only when Settings → Show terminal in threads is on. Above: the
 * agent's own output for its latest turn (the run's log). Below: one command
 * line at a time, run on the computer in the thread's folder under its
 * sandbox (`POST /api/devices/:id/terminal`). There is no live keyboard into
 * a program, so the keys work on the command line: Esc clears it, Tab
 * completes it from earlier commands, ← → move in it, ↑ ↓ walk the earlier
 * commands, and Ctrl+C stops the command that is running.
 */

type Props = {
  turn: Turn;
  /** The thread's folder on the computer: commands run there. */
  folder: string | null;
  deviceId: string | null;
  live: boolean;
  /** Read the agent's output only while the tab is shown. */
  visible: boolean;
  bottomInset: number;
};

type Ran = { id: string; line: string; output: string; done: boolean; exitCode: number | null };

export function TerminalView({ turn, folder, deviceId, live, visible, bottomInset }: Props) {
  const log = useTurnLog(turn.id, live && visible, visible);
  // Follow new output only while the person is at the bottom; scrolling up to read stays put.
  const atBottom = useRef(true);
  const [line, setLine] = useState('');
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [history, setHistory] = useState<string[]>([]);
  const [historyAt, setHistoryAt] = useState<number | null>(null);
  const [ran, setRan] = useState<Ran[]>([]);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const aborts = useRef(new Set<AbortController>());

  useEffect(() => {
    const running = aborts.current;
    return () => running.forEach((controller) => controller.abort());
  }, []);

  const runningCommand = ran.find((row) => !row.done);

  function setCursor(at: number) {
    const clamped = Math.max(0, Math.min(line.length, at));
    setSelection({ start: clamped, end: clamped });
  }

  function replaceLine(next: string) {
    setLine(next);
    setSelection({ start: next.length, end: next.length });
  }

  async function follow(runId: string) {
    const controller = new AbortController();
    aborts.current.add(controller);
    let after = -1;
    try {
      for (;;) {
        const out = await terminalOutput(deviceId!, runId, after, controller.signal);
        const text = out.chunks.map((chunk) => chunk.text).join('');
        if (out.chunks.length) after = out.chunks[out.chunks.length - 1]!.seq;
        setRan((prev) => prev.map((row) => (row.id === runId ? { ...row, output: row.output + text, done: out.done, exitCode: out.exitCode ?? null } : row)));
        if (out.done) break;
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setRan((prev) => prev.map((row) => (row.id === runId ? { ...row, output: `${row.output}${error instanceof Error ? error.message : 'Lost the output.'}\n`, done: true } : row)));
      }
    } finally {
      aborts.current.delete(controller);
    }
  }

  async function run(confirmed = false) {
    const command = line.trim();
    if (!command || !deviceId || busy) return;
    setBusy(true);
    try {
      const started = await startTerminalCommand(deviceId, folder, command, confirmed);
      if ('confirm' in started) {
        Alert.alert('Run this command?', `${command}\n\nThe computer asks you to confirm it first.`, [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Run', onPress: () => void run(true) },
        ]);
        return;
      }
      setHistory((prev) => [command, ...prev.filter((row) => row !== command)].slice(0, 50));
      setHistoryAt(null);
      replaceLine('');
      setRan((prev) => [...prev, { id: started.runId, line: command, output: '', done: false, exitCode: null }]);
      void follow(started.runId);
    } catch (error) {
      // The command stays on the line, to run again.
      Alert.alert("Couldn't run it", error instanceof Error ? error.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  }

  function key(name: 'esc' | 'tab' | 'left' | 'up' | 'down' | 'right' | 'ctrl-c') {
    switch (name) {
      case 'esc':
        replaceLine('');
        setHistoryAt(null);
        return;
      case 'tab': {
        const match = history.find((row) => row.startsWith(line) && row !== line);
        if (match) replaceLine(match);
        return;
      }
      case 'left':
        setCursor(selection.start - 1);
        return;
      case 'right':
        setCursor(selection.end + 1);
        return;
      case 'up': {
        const next = historyAt === null ? 0 : Math.min(history.length - 1, historyAt + 1);
        if (history[next] !== undefined) {
          setHistoryAt(next);
          replaceLine(history[next]!);
        }
        return;
      }
      case 'down': {
        if (historyAt === null) return;
        const next = historyAt - 1;
        setHistoryAt(next < 0 ? null : next);
        replaceLine(next < 0 ? '' : history[next]!);
        return;
      }
      case 'ctrl-c':
        if (runningCommand && deviceId) {
          void killTerminalCommand(deviceId, runningCommand.id).catch((error: unknown) => Alert.alert("Couldn't stop it", error instanceof Error ? error.message : 'Try again.'));
        } else {
          replaceLine('');
        }
    }
  }

  const KEYS: { label: string; name: Parameters<typeof key>[0]; a11y: string; wide?: boolean }[] = [
    { label: 'Esc', name: 'esc', a11y: 'Escape: clear the line' },
    { label: 'Tab', name: 'tab', a11y: 'Tab: complete from earlier commands' },
    { label: '←', name: 'left', a11y: 'Move left' },
    { label: '↑', name: 'up', a11y: 'Earlier command' },
    { label: '↓', name: 'down', a11y: 'Later command' },
    { label: '→', name: 'right', a11y: 'Move right' },
    { label: 'Ctrl+C', name: 'ctrl-c', a11y: runningCommand ? 'Control C: stop the command' : 'Control C: clear the line', wide: true },
  ];

  const text = log.data ?? '';
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: space.screen, paddingBottom: space.lg }}
        scrollEventThrottle={64}
        onScroll={({ nativeEvent }) => {
          atBottom.current = nativeEvent.contentOffset.y + nativeEvent.layoutMeasurement.height >= nativeEvent.contentSize.height - 40;
        }}
        onContentSizeChange={() => {
          if (atBottom.current) scroll.current?.scrollToEnd({ animated: false });
        }}>
        {log.isPending ? <AppText variant="terminal" style={{ color: colors.mu2 }}>Reading the agent’s output…</AppText> : null}
        {log.isError ? <AppText variant="terminal" style={{ color: colors.red }}>{log.error instanceof Error ? log.error.message : 'The output could not be read.'}</AppText> : null}
        {text ? <LogText text={text} /> : null}
        {ran.map((row) => (
          <View key={row.id} style={{ marginTop: space.sm }}>
            <AppText variant="terminal" selectable>
              <AppText variant="terminal" style={{ color: colors.green }}>{'› '}</AppText>
              <AppText variant="terminal" style={{ color: colors.tx, fontWeight: '600' }}>{row.line}</AppText>
            </AppText>
            {row.output ? (
              <AppText variant="terminal" selectable>
                {row.output}
              </AppText>
            ) : null}
            {row.done && row.exitCode !== null && row.exitCode !== 0 ? <AppText variant="terminal" style={{ color: colors.red }}>{`exit ${row.exitCode}`}</AppText> : null}
          </View>
        ))}
        <AppText variant="terminal" accessibilityElementsHidden>
          <AppText variant="terminal" style={{ color: colors.green }}>{'› '}</AppText>
          {runningCommand ? '' : '▌'}
        </AppText>
      </ScrollView>

      <View style={{ paddingHorizontal: space.screen, paddingBottom: space.sm, flexDirection: 'row', gap: space.sm }}>
        <AppText variant="terminal" style={{ color: live ? colors.green : colors.mu2 }}>●</AppText>
        <AppText variant="terminal" numberOfLines={1} style={{ flex: 1, color: colors.mu2 }}>
          {[turn.model, folderName(folder), turn.branch].filter(Boolean).join('  ·  ')}
        </AppText>
      </View>

      <View style={{ flexDirection: 'row', gap: 7, paddingHorizontal: 12, paddingBottom: space.sm }}>
        {KEYS.map((row) => (
          <Pressable
            key={row.name}
            accessibilityRole="button"
            accessibilityLabel={row.a11y}
            onPress={() => key(row.name)}
            hitSlop={{ top: 5, bottom: 5 }}
            style={({ pressed }) => ({ flex: row.wide ? 1.6 : 1, height: 34, borderRadius: radius.key, backgroundColor: pressed ? colors.s3 : colors.s2, alignItems: 'center', justifyContent: 'center' })}>
            <AppText variant="mono" style={{ color: colors.tx2 }}>
              {row.label}
            </AppText>
          </Pressable>
        ))}
      </View>

      <View style={{ paddingHorizontal: 14, paddingBottom: bottomInset + space.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 58, paddingLeft: space.lg, paddingRight: 6, borderRadius: radius.capsule, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.glassLine }}>
          <TextInput
            value={line}
            onChangeText={(next) => {
              setLine(next);
              setHistoryAt(null);
            }}
            selection={selection}
            onSelectionChange={(event) => setSelection(event.nativeEvent.selection)}
            placeholder={deviceId ? 'Type a command…' : 'This thread has no computer'}
            placeholderTextColor={colors.mu}
            editable={Boolean(deviceId)}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            returnKeyType="send"
            onSubmitEditing={() => void run()}
            accessibilityLabel="Command"
            style={[type.mono, { flex: 1, color: colors.tx }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Run command"
            accessibilityState={{ disabled: !line.trim() || busy }}
            disabled={!line.trim() || busy}
            onPress={() => void run()}
            style={{ width: 46, height: 46, borderRadius: radius.capsule, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', opacity: line.trim() && !busy ? 1 : 0.55 }}>
            <Icon name="send" size={20} color={colors.bg} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** The agent's output, with its prompt, step bullets and notes tinted as a terminal shows them. */
function LogText({ text }: { text: string }) {
  const lines = text.replace(/\n+$/, '').split('\n');
  return (
    <AppText variant="terminal" selectable>
      {lines.map((row, index) => {
        const end = index < lines.length - 1 ? '\n' : '';
        if (row.startsWith('›')) {
          return (
            <AppText key={index} variant="terminal">
              <AppText variant="terminal" style={{ color: colors.green }}>›</AppText>
              <AppText variant="terminal" style={{ color: colors.tx, fontWeight: '600' }}>{`${row.slice(1)}${end}`}</AppText>
            </AppText>
          );
        }
        if (row.startsWith('●')) {
          return (
            <AppText key={index} variant="terminal">
              <AppText variant="terminal" style={{ color: colors.blue }}>●</AppText>
              {`${row.slice(1)}${end}`}
            </AppText>
          );
        }
        if (row.startsWith('✻')) {
          return (
            <AppText key={index} variant="terminal" style={{ color: colors.mu2 }}>
              {`${row}${end}`}
            </AppText>
          );
        }
        return (
          <AppText key={index} variant="terminal">
            {`${row}${end}`}
          </AppText>
        );
      })}
    </AppText>
  );
}
