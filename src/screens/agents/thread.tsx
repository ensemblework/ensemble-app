import { FlashList, type FlashListRef } from '@shopify/flash-list';
import * as ImagePicker from 'expo-image-picker';
import { Stack, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Pressable, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { isLive, useAnswerAsk, useAttachImages, useSendMessage, useStopTurn, useThread, useTurnFiles, useTurnRun, watchThread, type ChangedFile } from '@/api/hub/threads';
import { useDeleteThread, useRenameThread } from '@/api/hub/threads-actions';
import { AppText } from '@/components/app-text';
import { Composer } from '@/components/composer';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { GlassSurface } from '@/components/glass-surface';
import { HeaderCapsule } from '@/components/header-capsule';
import { useHeaderOverlap } from '@/components/header-overlap';
import { Icon } from '@/components/icon';
import { KeyboardRoom } from '@/components/keyboard-room';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { TraceRow } from '@/components/trace-row';
import { useSheetState } from '@/components/use-sheet-state';
import { usePhoneSettings } from '@/stores/phone-settings';
import { colors, radius, size, space } from '@/theme';
import { goBackOr } from '@/utils/go-back';
import { haptics } from '@/utils/haptics';

import { AgentMark, engineLabel } from './agent-mark';
import { PickerSheet } from './picker-sheet';
import { usePinnedThreads } from './pinned-threads';
import { RenameSheet } from './rename-sheet';
import { useSeenThreads } from './seen-threads';
import { AgentReply, ArtifactsRow, AskCard, ChangesRow, CiLine, MyMessage, NoteLine, type AskAnswer } from './thread-parts';
import { changesTurn, chatItems, pullRequestUrl, type ChatItem } from './thread-model';
import { AgentTraceSheet, ChangesSheet, TerminalSheet } from './thread-sheets';

type TraceItem = Extract<ChatItem, { type: 'trace' }>;

/**
 * An agent thread, as the Claude and ChatGPT iPhone apps lay a chat out:
 * everything is in the chat. Your messages; while the agent works, a short
 * row for each run of its thinking and tool calls (tap for the steps) and
 * its words as they arrive; once it finished, "Worked for 2m 38s" and its
 * answer; the Allow card; what it changed (view only) with View PR, the
 * files it left and the checks. The composer steers a working agent, and
 * Stop stops it. The ••• menu renames, pins, opens the pull request, stops,
 * shows the terminal (when Settings turns it on) and deletes the thread.
 */
export function ThreadScreen() {
  const { threadId } = useLocalSearchParams<{ threadId: string }>();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderOverlap();
  const focused = useIsFocused();
  const thread = useThread(threadId, focused);
  const detail = thread.data;
  const turns = detail?.turns ?? [];
  // The server's turns only: a message still on its way (`local-…`) has nothing to stop, steer or read yet.
  const serverTurns = turns.filter((turn) => !turn.id.startsWith('local-'));
  const last = serverTurns.at(-1);
  const live = isLive(last?.status);
  const run = useTurnRun(live ? last?.runId : null, live && focused);
  const withFiles = changesTurn(serverTurns);
  const files = useTurnFiles(withFiles && !isLive(withFiles.status) ? withFiles.id : null);
  const showTerminal = usePhoneSettings((s) => s.showTerminalInThreads);
  const pinned = usePinnedThreads((s) => s.ids.includes(threadId));
  const togglePin = usePinnedThreads((s) => s.toggle);
  const markSeen = useSeenThreads((s) => s.see);
  const send = useSendMessage(threadId);
  const stop = useStopTurn(threadId);
  const answer = useAnswerAsk(threadId);
  const attach = useAttachImages(threadId);
  const rename = useRenameThread();
  const remove = useDeleteThread();
  const [draft, setDraft] = useState('');
  const [menu, setMenu] = useState(false);
  const renaming = useSheetState<true>();
  const [terminal, setTerminal] = useState(false);
  const trace = useSheetState<TraceItem>();
  const changes = useSheetState<ChangedFile[]>();
  const [attached, setAttached] = useState(0);
  const listRef = useRef<FlashListRef<ChatItem>>(null);
  const [showJump, setShowJump] = useState(false);
  const keyboard = useReanimatedKeyboardAnimation();
  // Under the keyboard the home-indicator inset is covered already: the composer drops it as the keyboard opens.
  const composerPad = useAnimatedStyle(() => ({ paddingBottom: interpolate(keyboard.progress.value, [0, 1], [insets.bottom + space.xs, space.xs]) }));

  useWatchThread(threadId);

  // Read: the latest turn has been seen here (Agents home's Unread filter).
  const lastId = last?.id;
  useEffect(() => {
    if (focused && lastId && !live) markSeen(threadId, lastId);
  }, [focused, lastId, live, markSeen, threadId]);

  const items = useMemo(() => (detail ? chatItems(detail, run.data, files.data) : []), [detail, run.data, files.data]);
  // An open sheet follows its row while the turn works (new steps, the running one finishing).
  const shownTrace = trace.value;
  const liveTrace = shownTrace ? ((items.find((item) => item.key === shownTrace.key && item.type === 'trace') as TraceItem | undefined) ?? shownTrace) : null;
  const engine = last?.provider ?? turns.at(-1)?.provider ?? null;
  const agent = engineLabel(engine);
  const asking = (detail?.asks ?? []).some((ask) => ask.canAnswer);
  const lastWithPr = [...serverTurns].reverse().find((turn) => pullRequestUrl(turn));
  const prUrl = lastWithPr ? pullRequestUrl(lastWithPr) : null;
  const title = detail?.thread.title ?? 'Thread';

  // A long reply leaves the end out of sight: ↓ appears once it is a screen away, as in the Claude app.
  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const show = contentSize.height - layoutMeasurement.height - contentOffset.y > JUMP_AFTER;
    if (show !== showJump) setShowJump(show);
  }

  function sendMessage(text: string) {
    if (!detail || !text) return;
    setDraft('');
    send.mutate(
      { text, detail },
      {
        onSuccess: () => setAttached(0),
        onError: (error) => {
          // The message comes back to the composer, to send again.
          setDraft((current) => current || text);
          haptics.error();
          Alert.alert("Couldn't send", error instanceof Error ? error.message : 'Try again.');
        },
      },
    );
  }

  function stopTurn() {
    if (!last || !live) return;
    stop.mutate(last.id, { onError: (error) => Alert.alert("Couldn't stop", error instanceof Error ? error.message : 'Try again.') });
  }

  function deleteThread() {
    Alert.alert('Delete this thread?', 'It goes to the Bin, where you can restore it for 7 days.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          // The screen closes at once; the promise still reports a failure after it has gone.
          remove.mutateAsync(threadId).then(
            () => haptics.success(),
            (error: unknown) => Alert.alert("Couldn't delete it", error instanceof Error ? error.message : 'Try again.'),
          );
          goBackOr('/agents');
        },
      },
    ]);
  }

  async function attachImages() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 4, base64: true, quality: 0.8 });
    if (result.canceled) return;
    const images = result.assets
      .filter((asset) => asset.base64)
      .map((asset, index) => ({ uri: asset.uri, base64: asset.base64!, filename: asset.fileName ?? `image-${Date.now()}-${index}.jpg`, mediaType: asset.mimeType ?? 'image/jpeg' }));
    attach.mutate(images, {
      onSuccess: (count) => setAttached((prev) => prev + count),
      onError: (error) => Alert.alert("Couldn't attach", error instanceof Error ? error.message : 'Try again.'),
    });
  }

  const listTop = headerHeight + space.sm;
  const terminalTurn = last ?? null;

  const menuOptions = [
    { key: 'rename', label: 'Rename' },
    { key: 'pin', label: pinned ? 'Unpin from Agents' : 'Pin to Agents' },
    ...(prUrl ? [{ key: 'pr', label: 'View pull request' }] : []),
    ...(live && last ? [{ key: 'stop', label: 'Stop the agent' }] : []),
    ...(showTerminal && terminalTurn ? [{ key: 'terminal', label: 'Terminal' }] : []),
    // The web refuses to delete a thread while its agent works.
    ...(live ? [] : [{ key: 'delete', label: 'Delete thread' }]),
  ];

  function onAnswer(id: string, input: AskAnswer) {
    haptics.tap();
    answer.mutate(
      { id, ...input },
      {
        onError: (error) => {
          if (error instanceof ApiError && error.status === 409) return;
          haptics.error();
          Alert.alert("Couldn't answer", error instanceof Error ? error.message : 'Try again.');
        },
      },
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerTitleAlign: 'center',
          headerTitle: () => (detail ? <HeaderCapsule title={title} leading={<AgentMark engine={engine} size={30} />} status={asking ? 'needs-you' : live ? 'working' : 'idle'} /> : null),
          headerRight: () => <GlassButton icon="more" label="Thread actions" onPress={() => setMenu(true)} />,
        }}
      />
      <KeyboardRoom style={{ backgroundColor: colors.bg }}>
        {thread.isPending ? <ThreadLoading top={listTop} /> : null}
        {thread.isError && !detail ? (
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <ErrorState title="Couldn't load this thread" body={thread.error instanceof Error ? thread.error.message : undefined} onRetry={() => void thread.refetch()} />
          </View>
        ) : null}
        {detail ? (
          <View style={{ flex: 1 }}>
            <FlashList
              ref={listRef}
              data={items}
              keyExtractor={(item) => item.key}
              getItemType={(item) => item.type}
              maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: 0.2 }}
              // Tall replies settle their height after the first layout: land on the newest message once they have.
              onLoad={() => setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 60)}
              onScroll={onScroll}
              scrollEventThrottle={64}
              keyboardDismissMode="interactive"
              contentContainerStyle={{ paddingTop: listTop, paddingHorizontal: space.screen, paddingBottom: space.lg }}
              ItemSeparatorComponent={RowGap}
              ListEmptyComponent={
                <AppText variant="callout" style={{ color: colors.mu, textAlign: 'center', paddingTop: space.xxl }}>
                  {`No messages yet. Ask ${agent} below.`}
                </AppText>
              }
              renderItem={({ item }) => <ChatRow item={item} agent={agent} onOpenTrace={trace.open} onOpenChanges={changes.open} onAnswer={onAnswer} />}
            />
            {showJump ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Jump to the end"
                hitSlop={4}
                onPress={() => {
                  haptics.tap();
                  listRef.current?.scrollToEnd({ animated: true });
                }}
                style={{ position: 'absolute', bottom: space.xs, alignSelf: 'center', width: size.iconButton, height: size.iconButton, alignItems: 'center', justifyContent: 'center' }}>
                <GlassSurface fill="glass" interactive style={{ width: 38, height: 38, borderRadius: radius.capsule, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="scrollDown" size={18} />
                </GlassSurface>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {detail ? (
          <Animated.View style={[{ paddingHorizontal: 14, paddingTop: space.xs, gap: space.xs }, composerPad]}>
            {attached ? (
              <AppText variant="caption" style={{ paddingHorizontal: space.sm }}>{`${attached} ${attached === 1 ? 'image goes' : 'images go'} with your next message.`}</AppText>
            ) : null}
            <Composer
              placeholder={live ? `Steer ${agent}…` : `Ask ${agent}`}
              value={draft}
              onChangeText={setDraft}
              onSend={sendMessage}
              running={live}
              sendWhileRunning
              onStop={stopTurn}
              onAttach={() => void attachImages()}
              idleIcon="send"
            />
          </Animated.View>
        ) : null}
      </KeyboardRoom>

      <PickerSheet
        visible={menu}
        title={title}
        options={menuOptions}
        onPick={(key) => {
          if (key === 'rename') setTimeout(() => renaming.open(true), MODAL_SWAP_MS);
          if (key === 'pin') {
            haptics.select();
            togglePin(threadId);
          }
          if (key === 'pr' && prUrl) void WebBrowser.openBrowserAsync(prUrl);
          if (key === 'stop') stopTurn();
          if (key === 'terminal') setTimeout(() => setTerminal(true), MODAL_SWAP_MS);
          if (key === 'delete') setTimeout(deleteThread, MODAL_SWAP_MS);
        }}
        onClose={() => setMenu(false)}
      />
      <RenameSheet
        visible={renaming.visible}
        formKey={renaming.opened}
        title={title}
        onSave={(next) => rename.mutate({ id: threadId, title: next }, { onError: (error) => Alert.alert("Couldn't rename it", error instanceof Error ? error.message : 'Try again.') })}
        onClose={renaming.close}
      />
      <AgentTraceSheet item={liveTrace} visible={trace.visible} onClose={trace.close} />
      <ChangesSheet files={changes.value} visible={changes.visible} onClose={changes.close} />
      {showTerminal ? (
        <TerminalSheet
          visible={terminal}
          turn={terminalTurn}
          folder={detail?.thread.place.folder ?? terminalTurn?.folder ?? null}
          deviceId={detail?.thread.place.deviceId ?? terminalTurn?.deviceId ?? null}
          live={live}
          onClose={() => setTerminal(false)}
        />
      ) : null}
    </>
  );
}

/** One sheet closes before the next opens (iOS presents one at a time). */
const MODAL_SWAP_MS = 350;

/** How far from the end (pt) before the ↓ button shows. */
const JUMP_AFTER = 600;

/** The gap between chat rows (a stable component, so rows do not remount on each poll). */
function RowGap() {
  return <View style={{ height: 14 }} />;
}

/** How often the "this thread is open" mark is renewed: the server keeps it 40 s (the web renews every 15 s). */
const WATCH_RENEW_MS = 15_000;

/**
 * While the thread is in front and the app is open, its agent's asks wait
 * here before going to Needs me. Leaving the screen or the app lets them go.
 */
function useWatchThread(threadId: string) {
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setInterval> | null = null;
      const start = () => {
        if (timer) return;
        watchThread(threadId, true);
        timer = setInterval(() => watchThread(threadId, true), WATCH_RENEW_MS);
      };
      const end = () => {
        if (!timer) return;
        clearInterval(timer);
        timer = null;
        watchThread(threadId, false);
      };
      if (AppState.currentState !== 'background') start();
      const sub = AppState.addEventListener('change', (state) => (state === 'background' ? end() : start()));
      return () => {
        sub.remove();
        end();
      };
    }, [threadId]),
  );
}

/**
 * One chat row. Rows with their own state (an image's size) are keyed by
 * their item: FlashList reuses rows, and a reused row must not keep the
 * state of the item it showed before.
 */
function ChatRow({
  item,
  agent,
  onOpenTrace,
  onOpenChanges,
  onAnswer,
}: {
  item: ChatItem;
  agent: string;
  onOpenTrace: (item: TraceItem) => void;
  onOpenChanges: (files: ChangedFile[]) => void;
  onAnswer: (id: string, input: AskAnswer) => void;
}) {
  switch (item.type) {
    case 'me':
      return <MyMessage text={item.text} pending={item.pending} />;
    case 'trace': {
      const opens = Boolean(item.steps?.length || item.runId || item.notes.length);
      return <TraceRow label={item.label} hint={item.hint ?? undefined} onPress={opens ? () => onOpenTrace(item) : undefined} />;
    }
    case 'reply':
      return <AgentReply key={item.key} text={item.text} streaming={item.streaming} last={item.last} />;
    case 'note':
      return <NoteLine text={item.text} tone={item.tone} />;
    case 'artifacts':
      return <ArtifactsRow chips={item.chips} images={item.images} engine={item.engine} jobId={item.jobId} />;
    case 'changes':
      return <ChangesRow files={item.files} added={item.added} removed={item.removed} prUrl={item.prUrl} onOpen={() => onOpenChanges(item.files)} />;
    case 'ci':
      return <CiLine text={item.text} />;
    case 'ask':
      return <AskCard view={item.view} agent={agent} onAnswer={(input) => onAnswer(item.view.ask.id, input)} />;
  }
}

function ThreadLoading({ top }: { top: number }) {
  return (
    <View accessibilityLabel="Loading thread" style={{ paddingTop: top, paddingHorizontal: space.screen, gap: 14 }}>
      <View style={{ alignSelf: 'flex-end', width: '55%' }}>
        <LoadingSkeleton height={48} radius={radius.xl} />
      </View>
      <LoadingSkeleton height={34} width="50%" radius={radius.sm} />
      <LoadingSkeleton height={120} radius={radius.xl} />
    </View>
  );
}
