import { FlashList } from '@shopify/flash-list';
import * as ImagePicker from 'expo-image-picker';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isLive, useAnswerAsk, useAttachImages, useSendMessage, useStopTurn, useThread, useTurnFiles, useTurnRun, watchThread } from '@/api/hub/threads';
import { AppText } from '@/components/app-text';
import { Composer } from '@/components/composer';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { HeaderCapsule } from '@/components/header-capsule';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { usePhoneSettings } from '@/stores/phone-settings';
import { colors, radius, size, space } from '@/theme';

import { AgentMark, engineLabel } from './agent-mark';
import { PickerSheet } from './picker-sheet';
import { usePinnedThreads } from './pinned-threads';
import { TerminalView } from './terminal';
import { chatItems, pullRequestUrl, reviewTurn, type ChatItem } from './thread-model';
import { ArtifactsRow, AskCard, ChangesCard, CiLine, MyMessage, NoteLine, ReplyBubble, StepsCard, ThoughtRow } from './thread-parts';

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
  const headerHeight = useHeaderHeight();
  const thread = useThread(threadId);
  const detail = thread.data;
  const turns = detail?.turns ?? [];
  const last = turns.at(-1);
  const live = isLive(last?.status);
  const run = useTurnRun(live ? last?.runId : null, live);
  const changesTurn = reviewTurn(turns);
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
  const [draft, setDraft] = useState('');
  const [menu, setMenu] = useState(false);
  const [attached, setAttached] = useState(0);

  // While the thread is open, its agent's asks wait here before going to Needs me.
  useEffect(() => {
    watchThread(threadId, true);
    return () => watchThread(threadId, false);
  }, [threadId]);

  const items = useMemo(() => (detail ? chatItems(detail, run.data, files.data) : []), [detail, run.data, files.data]);
  const engine = last?.provider ?? null;
  const agent = engineLabel(engine);
  const asking = (detail?.asks ?? []).some((ask) => ask.canAnswer);
  const prUrl = changesTurn ? pullRequestUrl(changesTurn) : null;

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
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
        {tab === 'terminal' && last ? (
          <View style={{ flex: 1, paddingTop: listTop }}>
            <TerminalView turn={last} folder={detail?.thread.place.folder ?? null} deviceId={detail?.thread.place.deviceId ?? last.deviceId} live={live} bottomInset={insets.bottom} />
          </View>
        ) : (
          <>
            {thread.isPending ? <ThreadLoading top={listTop} /> : null}
            {thread.isError && !detail ? (
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <ErrorState title="Couldn't load this thread" body={thread.error instanceof Error ? thread.error.message : undefined} onRetry={() => void thread.refetch()} />
              </View>
            ) : null}
            {detail ? (
              <FlashList
                data={items}
                keyExtractor={(item) => item.key}
                getItemType={(item) => item.type}
                maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: 0.2 }}
                contentContainerStyle={{ paddingTop: listTop, paddingHorizontal: space.screen, paddingBottom: space.lg }}
                ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
                ListEmptyComponent={
                  <AppText variant="callout" style={{ color: colors.mu, textAlign: 'center', paddingTop: space.xxl }}>
                    {`No messages yet. Ask ${agent} below.`}
                  </AppText>
                }
                renderItem={({ item }) => <ChatRow item={item} agent={agent} onOpenChanges={openChanges} onAnswer={(input) => answer.mutate({ id: item.type === 'ask' ? item.view.ask.id : '', ...input })} />}
              />
            ) : null}
            {detail ? (
              <View style={{ paddingHorizontal: 14, paddingBottom: insets.bottom + space.xs, paddingTop: space.xs, gap: space.xs }}>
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
                  onStop={() => last && stop.mutate(last.id, { onError: (error) => Alert.alert("Couldn't stop", error instanceof Error ? error.message : 'Try again.') })}
                  onAttach={() => void attachImages()}
                  showMic={!live}
                />
              </View>
            ) : null}
          </>
        )}
      </KeyboardAvoidingView>

      <View pointerEvents="box-none" style={{ position: 'absolute', top: tabsTop, left: 0, right: 0, alignItems: 'center' }}>
        <ThreadTabs
          values={tabs}
          selected={tab === 'terminal' ? 2 : 0}
          onChange={(index) => {
            if (index === 1) openChanges();
            else setTab(index === 2 ? 'terminal' : 'chat');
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
          if (key === 'stop' && last) stop.mutate(last.id);
        }}
        onClose={() => setMenu(false)}
      />
    </>
  );
}

function ChatRow({ item, agent, onOpenChanges, onAnswer }: { item: ChatItem; agent: string; onOpenChanges: () => void; onAnswer: (input: { decision: 'allow' | 'deny'; scope?: 'once' | 'session'; reason?: string }) => void }) {
  switch (item.type) {
    case 'me':
      return <MyMessage text={item.text} pending={item.pending} />;
    case 'thought':
      return <ThoughtRow seconds={item.seconds} text={item.text} />;
    case 'steps':
      return <StepsCard steps={item.steps} />;
    case 'reply':
      return <ReplyBubble text={item.text} streaming={item.streaming} />;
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
 * Each segment is as wide as its label, as in the mockup. Terminal carries
 * the "Adv" mark: it shows only when Settings turns it on.
 */
function ThreadTabs({ values, selected, onChange }: { values: readonly string[]; selected: number; onChange: (index: number) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', height: size.segmentGlass, padding: 3, borderRadius: radius.lg, backgroundColor: colors.segment, borderWidth: 1, borderColor: colors.glassLine }}>
      {values.map((value, index) => {
        const on = index === selected;
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={value === 'Changes' ? 'Changes, opens Changes review' : value}
            onPress={() => onChange(index)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, borderRadius: (size.segmentGlass - 6) / 2, backgroundColor: on ? colors.segmentOn : 'transparent' }}>
            <AppText variant="buttonSmall" style={{ fontWeight: '500', color: on ? colors.tx : colors.mu }}>
              {value}
            </AppText>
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
