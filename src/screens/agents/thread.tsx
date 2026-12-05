import { FlashList, type FlashListRef } from '@shopify/flash-list';
import * as ImagePicker from 'expo-image-picker';
import { Stack, router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Pressable, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { KeyboardAvoidingView, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { isLive, useAnswerAsk, useAttachImages, useSendMessage, useStopTurn, useThread, useTurnFiles, useTurnRun, watchThread } from '@/api/hub/threads';
import { AppText } from '@/components/app-text';
import { Composer } from '@/components/composer';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { GlassSurface } from '@/components/glass-surface';
import { HeaderCapsule } from '@/components/header-capsule';
import { useHeaderOverlap } from '@/components/header-overlap';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { usePhoneSettings } from '@/stores/phone-settings';
import { colors, radius, size, space } from '@/theme';

import { AgentMark, engineLabel } from './agent-mark';
import { PickerSheet } from './picker-sheet';
import { usePinnedThreads } from './pinned-threads';
import { TerminalView } from './terminal';
import { chatItems, pullRequestUrl, reviewTurn, type ChatItem } from './thread-model';
import { AgentReply, ArtifactsRow, AskCard, ChangesCard, CiLine, MyMessage, NoteLine, StepsCard, ThoughtRow, WorkedRow, type AskAnswer } from './thread-parts';

/**
 * An agent thread (design/02-agents/02-thread-live.png, 03-thread-artifacts.png):
 * header capsule, Chat / Changes (and Terminal when Settings turns it on),
 * your messages, the agent's thinking and steps, its reply as it arrives, the
 * Allow card, the files it left, the Changes card and the checks line. The
 * composer steers a working agent, and Stop stops it.
 *
 * Changes opens Changes review over the thread. Agent output is view only.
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
  const changesTurn = reviewTurn(serverTurns);
  const files = useTurnFiles(changesTurn && !isLive(changesTurn.status) ? changesTurn.id : null);
  const showTerminal = usePhoneSettings((s) => s.showTerminalInThreads);
  const pinned = usePinnedThreads((s) => s.ids.includes(threadId));
  const togglePin = usePinnedThreads((s) => s.toggle);
  const send = useSendMessage(threadId);
  const stop = useStopTurn(threadId);
  const answer = useAnswerAsk(threadId);
  const attach = useAttachImages(threadId);
  const [chosenTab, setTab] = useState<'chat' | 'terminal'>('chat');
  // Turning the setting off in Settings takes the terminal away at once.
  const tab = showTerminal ? chosenTab : 'chat';
  // Once opened, the terminal stays mounted (hidden) so a running command and its history survive a look at Chat.
  const [terminalOpened, setTerminalOpened] = useState(false);
  const [draft, setDraft] = useState('');
  const [menu, setMenu] = useState(false);
  const [attached, setAttached] = useState(0);
  const listRef = useRef<FlashListRef<ChatItem>>(null);
  const [showJump, setShowJump] = useState(false);
  const keyboard = useReanimatedKeyboardAnimation();
  // Under the keyboard the home-indicator inset is covered already: the composer drops it as the keyboard opens.
  const composerPad = useAnimatedStyle(() => ({ paddingBottom: interpolate(keyboard.progress.value, [0, 1], [insets.bottom + space.xs, space.xs]) }));

  useWatchThread(threadId);

  const items = useMemo(() => (detail ? chatItems(detail, run.data, files.data) : []), [detail, run.data, files.data]);
  const engine = last?.provider ?? turns.at(-1)?.provider ?? null;
  const agent = engineLabel(engine);
  const asking = (detail?.asks ?? []).some((ask) => ask.canAnswer);
  const prUrl = changesTurn ? pullRequestUrl(changesTurn) : null;

  // A long reply leaves the end out of sight: ↓ appears once it is a screen away, as in the Claude app.
  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const show = contentSize.height - layoutMeasurement.height - contentOffset.y > JUMP_AFTER;
    if (show !== showJump) setShowJump(show);
  }

  function openChanges() {
    router.push({ pathname: '/agents/changes/[threadId]', params: { threadId } });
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
          Alert.alert("Couldn't send", error instanceof Error ? error.message : 'Try again.');
        },
      },
    );
  }

  function stopTurn() {
    if (!last || !live) return;
    stop.mutate(last.id, { onError: (error) => Alert.alert("Couldn't stop", error instanceof Error ? error.message : 'Try again.') });
  }

  function answerAsk(id: string, input: AskAnswer) {
    answer.mutate(
      { id, ...input },
      {
        onError: (error) => {
          if (error instanceof ApiError && error.status === 409) return;
          Alert.alert("Couldn't answer", error instanceof Error ? error.message : 'Try again.');
        },
      },
    );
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

  const tabs = showTerminal ? ['Chat', 'Changes', 'Terminal'] : ['Chat', 'Changes'];
  const tabsTop = headerHeight + space.xs;
  const listTop = tabsTop + size.segmentGlass + space.lg;
  const terminalTurn = last ?? turns.at(-1);

  const menuOptions = [
    { key: 'pin', label: pinned ? 'Unpin from Agents' : 'Pin to Agents' },
    ...(prUrl ? [{ key: 'pr', label: 'View pull request' }] : []),
    ...(changesTurn ? [{ key: 'changes', label: 'Review changes' }] : []),
    ...(live && last ? [{ key: 'stop', label: 'Stop the agent' }] : []),
  ];

  return (
    <>
      <Stack.Screen
        options={{
          headerTitleAlign: 'center',
          headerTitle: () =>
            detail ? (
              <HeaderCapsule title={detail.thread.title} leading={<AgentMark engine={engine} size={30} />} status={asking ? 'needs-you' : live ? 'working' : 'idle'} />
            ) : null,
          headerRight: () => <GlassButton icon="more" label="Thread actions" onPress={() => setMenu(true)} />,
        }}
      />
      {/* Android: the screen starts below the opaque header, so the view measures where it is on screen. */}
      <KeyboardAvoidingView behavior="padding" automaticOffset={process.env.EXPO_OS === 'android'} style={{ flex: 1, backgroundColor: colors.bg }}>
        {showTerminal && terminalOpened && terminalTurn && !terminalTurn.id.startsWith('local-') ? (
          <View style={{ flex: 1, paddingTop: listTop, display: tab === 'terminal' ? 'flex' : 'none' }}>
            <TerminalView
              turn={terminalTurn}
              folder={detail?.thread.place.folder ?? terminalTurn.folder ?? null}
              deviceId={detail?.thread.place.deviceId ?? terminalTurn.deviceId}
              live={live}
              visible={tab === 'terminal' && focused}
              bottomInset={insets.bottom}
            />
          </View>
        ) : null}
        {tab === 'chat' ? (
          <>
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
                  renderItem={({ item }) => (
                    <ChatRow item={item} agent={agent} onOpenChanges={openChanges} onAnswer={(input) => item.type === 'ask' && answerAsk(item.view.ask.id, input)} />
                  )}
                />
                {showJump ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Jump to the end"
                    hitSlop={4}
                    onPress={() => listRef.current?.scrollToEnd({ animated: true })}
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
          </>
        ) : null}
      </KeyboardAvoidingView>

      <View pointerEvents="box-none" style={{ position: 'absolute', top: tabsTop, left: 0, right: 0, alignItems: 'center' }}>
        <ThreadTabs
          values={tabs}
          selected={tab === 'terminal' ? 2 : 0}
          changes={changesTurn ? changesTurn.files.length : null}
          onChange={(index) => {
            if (index === 1) {
              openChanges();
              return;
            }
            if (index === 2) setTerminalOpened(true);
            setTab(index === 2 ? 'terminal' : 'chat');
          }}
        />
      </View>

      <PickerSheet
        visible={menu}
        title={detail?.thread.title ?? 'Thread'}
        options={menuOptions}
        onPick={(key) => {
          if (key === 'pin') togglePin(threadId);
          if (key === 'pr' && prUrl) void WebBrowser.openBrowserAsync(prUrl);
          if (key === 'changes') openChanges();
          if (key === 'stop') stopTurn();
        }}
        onClose={() => setMenu(false)}
      />
    </>
  );
}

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
 * One chat row. Rows with their own state (open or not, an image's size) are
 * keyed by their item: FlashList reuses rows, and a reused row must not keep
 * the state of the item it showed before.
 */
function ChatRow({ item, agent, onOpenChanges, onAnswer }: { item: ChatItem; agent: string; onOpenChanges: () => void; onAnswer: (input: AskAnswer) => void }) {
  switch (item.type) {
    case 'me':
      return <MyMessage text={item.text} pending={item.pending} />;
    case 'thought':
      return <ThoughtRow key={item.key} seconds={item.seconds} text={item.text} />;
    case 'steps':
      return <StepsCard key={item.key} steps={item.steps} />;
    case 'worked':
      return <WorkedRow key={item.key} text={item.text} runId={item.runId} />;
    case 'reply':
      return <AgentReply key={item.key} text={item.text} streaming={item.streaming} />;
    case 'note':
      return <NoteLine text={item.text} tone={item.tone} />;
    case 'artifacts':
      return <ArtifactsRow chips={item.chips} images={item.images} engine={item.engine} jobId={item.jobId} />;
    case 'changes':
      return <ChangesCard count={item.count} added={item.added} removed={item.removed} prUrl={item.prUrl} onOpen={onOpenChanges} />;
    case 'ci':
      return <CiLine text={item.text} />;
    case 'ask':
      return <AskCard view={item.view} agent={agent} onAnswer={onAnswer} />;
  }
}

/**
 * Chat / Changes / Terminal, as the glass control under the header capsule.
 * Each segment is as wide as its label, as in the mockup. Changes says how
 * many files changed and is dimmed (and does nothing) until a turn changes
 * one. Terminal carries the "Adv" mark: it shows only when Settings turns it on.
 */
function ThreadTabs({ values, selected, changes, onChange }: { values: readonly string[]; selected: number; changes: number | null; onChange: (index: number) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', height: size.segmentGlass, padding: 3, borderRadius: radius.lg, backgroundColor: colors.segment, borderWidth: 1, borderColor: colors.glassLine }}>
      {values.map((value, index) => {
        const on = index === selected;
        const isChanges = value === 'Changes';
        const off = isChanges && !changes;
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on, disabled: off }}
            accessibilityLabel={isChanges ? (changes ? `Changes, ${changes} ${changes === 1 ? 'file' : 'files'}. Opens Changes review` : 'Changes, none yet') : value}
            disabled={off}
            onPress={() => onChange(index)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, borderRadius: (size.segmentGlass - 6) / 2, backgroundColor: on ? colors.segmentOn : 'transparent' }}>
            <AppText variant="buttonSmall" style={{ fontWeight: '500', color: on ? colors.tx : off ? colors.mu2 : colors.mu }}>
              {value}
            </AppText>
            {isChanges && changes ? (
              <AppText variant="buttonSmall" style={{ fontWeight: '500', color: colors.mu2, fontVariant: ['tabular-nums'] }}>
                {changes}
              </AppText>
            ) : null}
            {value === 'Terminal' ? (
              <AppText variant="fileMark" style={{ color: colors.mu, letterSpacing: 0.6 }}>
                ADV
              </AppText>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function ThreadLoading({ top }: { top: number }) {
  return (
    <View accessibilityLabel="Loading thread" style={{ paddingTop: top, paddingHorizontal: space.screen, gap: 14 }}>
      <View style={{ alignSelf: 'flex-end', width: '55%' }}>
        <LoadingSkeleton height={48} radius={radius.xl} />
      </View>
      <LoadingSkeleton height={46} radius={radius.xl} />
      <LoadingSkeleton height={120} radius={radius.xl} />
    </View>
  );
}
