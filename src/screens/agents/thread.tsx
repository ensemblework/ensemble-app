import { FlashList, type FlashListRef } from '@shopify/flash-list';
import * as ImagePicker from 'expo-image-picker';
import { Stack, useIsFocused, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeInDown, FadeOut, interpolate, useAnimatedStyle, useReducedMotion, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { usePresence } from '@/api/presence';
import { MODES } from '@/api/hub/assign-rules';
import { useDevices } from '@/api/hub/devices';
import { useSubscriptions } from '@/api/hub/models';
import { agentOptions, fitChoice, modelOf, modelTitle, pickerEngineModel, tuningLabel, type AgentChoice } from '@/api/hub/models-view';
import { useRoles, useSetProjectTeam } from '@/api/hub/roles';
import { sameTeam, teamLead, teamToSend, TEAM_OFF, type TeamChoice } from '@/api/hub/roles-model';
import {
  followUpSettings,
  isLive,
  useAnswerAsk,
  useAttachImages,
  useSendMessage,
  useStopTurn,
  useThread,
  useThreads,
  useTurnFiles,
  useTurnRun,
  watchThread,
  withChanges,
  type ChangedFile,
  type RunMode,
  type TurnSettings,
} from '@/api/hub/threads';
import { useEnsembleSkills } from '@/api/hub/thread-skills';
import { useAgentProjects, useDeleteThread, useRenameThread } from '@/api/hub/threads-actions';
import { AgentLogo } from '@/components/agent-logo';
import { ChoiceRow, ChoiceSheet } from '@/components/choice-sheet';
import { EffortSheet, hasTuning } from '@/components/effort-picker';
import { ModelPickerSheet } from '@/components/model-picker';
import { readableInset } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import { Composer } from '@/components/composer';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { headerRightButtons } from '@/components/header-buttons';
import { GlassSurface } from '@/components/glass-surface';
import { HeaderCapsule } from '@/components/header-capsule';
import { useHeaderOverlap } from '@/components/header-overlap';
import { Icon } from '@/components/icon';
import { KeyboardRoom } from '@/components/keyboard-room';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { usePaneWidth } from '@/components/split-view';
import { TraceRow } from '@/components/trace-row';
import { useSheetState } from '@/components/use-sheet-state';
import { useDrafts } from '@/screens/needs-me/drafts';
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
import { ThreadActivity } from './thread-activity';
import { SkillsChip, SkillsSheet } from './skills-sheet';
import { ComposerChip, TeamChip, TeamSheet } from './team-sheet';
import { leadsTeam, RoleBanner, TeamPanelSheet, TeamStrip } from './thread-team';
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
  // The agent finishes while you watch: a success tap when it is done, an error buzz when it failed. Once a turn.
  const watching = useRef<{ id: string; live: boolean } | null>(null);
  useEffect(() => {
    const was = watching.current;
    watching.current = last ? { id: last.id, live } : null;
    if (!focused || !last || !was || was.id !== last.id || !was.live || live) return;
    if (last.status === 'succeeded') haptics.success();
    else if (last.status === 'failed') haptics.error();
  }, [last, live, focused]);
  const withFiles = changesTurn(serverTurns);
  const files = useTurnFiles(withFiles && !isLive(withFiles.status) ? withFiles.id : null);
  const showTerminal = usePhoneSettings((s) => s.showTerminalInThreads);
  const pinned = usePinnedThreads((s) => s.ids.includes(threadId));
  const togglePin = usePinnedThreads((s) => s.toggle);
  const markSeen = useSeenThreads((s) => s.see);
  const send = useSendMessage(threadId);
  const stop = useStopTurn(threadId);
  const answer = useAnswerAsk(threadId);
  const clearReply = useDrafts((s) => s.clear);
  const attach = useAttachImages(threadId);
  const rename = useRenameThread();
  const remove = useDeleteThread();
  const [draft, setDraft] = useState('');
  const [menu, setMenu] = useState(false);
  const renaming = useSheetState<true>();
  const [terminal, setTerminal] = useState(false);
  const trace = useSheetState<TraceItem>();
  const changed = useSheetState<ChangedFile[]>();
  const [attached, setAttached] = useState(0);
  // What the person changed for the next messages here (agent, model, thinking, mode, team); null: as the last turn ran.
  // Kept with the thread they were made in: another thread opened in the same pane starts from its own last turn.
  const [changesFor, setChangesFor] = useState<{ threadId: string; value: Partial<TurnSettings> } | null>(null);
  const changes = changesFor?.threadId === threadId ? changesFor.value : null;
  const [settingFor, setSettingFor] = useState<{ threadId: string; sheet: 'agent' | 'tuning' | 'mode' | 'team' | 'skills' | 'panel' } | null>(null);
  const setting = settingFor?.threadId === threadId ? settingFor.sheet : null;
  const setSetting = (sheet: 'agent' | 'tuning' | 'mode' | 'team' | 'skills' | 'panel' | null) => setSettingFor(sheet ? { threadId, sheet } : null);
  const roles = useRoles();
  const roleList = roles.data ?? [];
  // Ensemble's skills: none (null) when the space has the Skills module off, and then no Skills chip.
  const ensembleSkills = useEnsembleSkills(Boolean(detail));
  const devices = useDevices();
  const subscriptions = useSubscriptions(Boolean(detail));
  const threads = useThreads();
  const projects = useAgentProjects(Boolean(detail));
  const setProjectTeam = useSetProjectTeam();
  const listRef = useRef<FlashListRef<ChatItem>>(null);
  // iPad: the conversation and the composer keep a readable width, centred in the pane.
  const paneWidth = usePaneWidth();
  const [showJump, setShowJump] = useState(false);
  const keyboard = useReanimatedKeyboardAnimation();
  // Under the keyboard the home-indicator inset is covered already: the composer drops it as the keyboard opens.
  const composerPad = useAnimatedStyle(() => ({ paddingBottom: interpolate(keyboard.progress.value, [0, 1], [insets.bottom + space.xs, space.xs]) }));

  // While the thread is in front and the app is active, its agent's asks hold their urgent alert a minute (they are in Needs me at once).
  usePresence(threadId, watchThread);

  // Read: the latest turn has been seen here (Agents home's Unread filter).
  const lastId = last?.id;
  useEffect(() => {
    if (focused && lastId && !live) markSeen(threadId, lastId);
  }, [focused, lastId, live, markSeen, threadId]);

  const items = useMemo(() => (detail ? chatItems(detail, run.data, files.data) : []), [detail, run.data, files.data]);
  // Rows on screen when the thread opened stay still; a message you send and what the agent does after it rise into place.
  const reduced = useReducedMotion();
  const [known] = useState(() => new Set<string>());
  // The rows of the first read are the ones already there: they never rise in.
  const seeded = known.size > 0 || items.length === 0;
  if (!seeded) for (const item of items) known.add(item.key);
  // An open sheet follows its row while the turn works (new steps, the running one finishing).
  const shownTrace = trace.value;
  const liveTrace = shownTrace ? ((items.find((item) => item.key === shownTrace.key && item.type === 'trace') as TraceItem | undefined) ?? shownTrace) : null;
  const engine = last?.provider ?? turns.at(-1)?.provider ?? null;
  const agent = engineLabel(engine);
  const asking = (detail?.asks ?? []).some((ask) => ask.canAnswer);
  // The agent stops to ask you something while you watch: one warning tap, so you look up.
  const wasAsking = useRef(asking);
  useEffect(() => {
    if (asking && !wasAsking.current && focused) haptics.warning();
    wasAsking.current = asking;
  }, [asking, focused]);
  const lastWithPr = [...serverTurns].reverse().find((turn) => pullRequestUrl(turn));
  const prUrl = lastWithPr ? pullRequestUrl(lastWithPr) : null;
  const title = detail?.thread.title ?? 'Thread';

  // The next message's settings: as the last turn ran, with what was changed here over them.
  const base = detail ? followUpSettings(detail) : null;
  const next = base ? withChanges(base, changes) : null;
  // A role's own thread works for its lead's team: it has no team of its own.
  const child = Boolean(detail?.thread.parent || detail?.thread.role);
  const teamShown = Boolean(next) && !child && roleList.length > 0;
  const team: TeamChoice = next?.team ?? TEAM_OFF;
  const leading = leadsTeam(detail);
  const project = threads.data?.find((row) => row.id === threadId)?.project ?? null;
  // The agents on the thread's computer, with their models as it reported them.
  const deviceId = next?.deviceId ?? null;
  const planComputer = subscriptions.data?.find((row) => row.id === deviceId) ?? null;
  const capabilities = devices.data?.find((row) => row.id === deviceId)?.capabilities;
  const agents = useMemo(() => agentOptions({ computer: planComputer, capabilities, keys: false }), [planComputer, capabilities]);
  const choice: AgentChoice | null = next
    ? { provider: next.engine, model: next.model ?? '', effort: next.effort ?? 'default', ...(next.context === 'long_context' ? { context: 'long_context' as const } : {}), ...(next.fast ? { fast: true } : {}) }
    : null;
  const chosenModel = modelOf(agents, choice);
  const modeTitle = MODES.find((row) => row.id === next?.mode)?.title ?? 'Mode';

  function change(patch: Partial<TurnSettings>) {
    setChangesFor((current) => ({ threadId, value: { ...(current?.threadId === threadId ? current.value : {}), ...patch } }));
  }

  function pickAgent(picked: AgentChoice) {
    const model = modelOf(agents, picked);
    const fitted = fitChoice(picked, model);
    change({ engine: fitted.provider, model: fitted.model || null, effort: fitted.effort && fitted.effort !== 'default' ? fitted.effort : null, context: fitted.context ?? null, fast: fitted.fast ?? false, view: pickerEngineModel(model) });
  }

  // A long reply leaves the end out of sight: ↓ appears once it is a screen away, as in the Claude app.
  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const show = contentSize.height - layoutMeasurement.height - contentOffset.y > JUMP_AFTER;
    if (show !== showJump) setShowJump(show);
  }

  function sendMessage(text: string) {
    if (!detail || !text) return;
    setDraft('');
    const sentTeam = teamShown ? teamToSend(team, roleList) : undefined;
    const teamChanged = changes?.team !== undefined;
    send.mutate(
      { text, detail, changes: { ...(changes ?? {}), ...(sentTeam ? { team: sentTeam } : {}) } },
      {
        onSuccess: () => {
          setAttached(0);
          // A team changed here becomes the one new threads in this project start with, as on the web.
          const projectTeam = projects.data?.find((row) => row.id === project?.id)?.team ?? null;
          if (sentTeam && teamChanged && project && !sameTeam(sentTeam, projectTeam)) {
            setProjectTeam.mutate({ projectId: project.id, team: sentTeam }, { onError: (error) => Alert.alert(`New threads in ${project.name} keep their old team`, error instanceof Error ? error.message : 'Try again.') });
          }
        },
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
        // A typed answer stays in its box until it went through (or was answered elsewhere).
        onSuccess: () => clearReply(id),
        onError: (error) => {
          if (error instanceof ApiError && error.status === 409) {
            clearReply(id);
            return;
          }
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
          ...headerRightButtons(() => <GlassButton icon="more" label="Thread actions" onPress={() => setMenu(true)} />),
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
          // The loading rows give way to the thread with a short fade, not a jump.
          <Animated.View entering={reduced ? undefined : FadeIn.duration(220)} style={{ flex: 1 }}>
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
              contentContainerStyle={{ paddingTop: listTop, paddingHorizontal: readableInset(paneWidth, space.screen), paddingBottom: space.lg }}
              ItemSeparatorComponent={RowGap}
              ListEmptyComponent={
                <AppText variant="callout" style={{ color: colors.mu, textAlign: 'center', paddingTop: space.xxl }}>
                  {`No messages yet. Ask ${agent} below.`}
                </AppText>
              }
              renderItem={({ item, index }) => {
                const row = <ChatRow item={item} agent={agent} onOpenTrace={trace.open} onOpenChanges={changed.open} onAnswer={onAnswer} />;
                const fresh = !reduced && !known.has(item.key) && index >= items.length - ARRIVES_WITHIN && rises(item);
                known.add(item.key);
                if (!fresh) return row;
                return <Animated.View entering={item.type === 'me' ? FadeInDown.springify().damping(18).stiffness(180) : FadeInDown.duration(260)}>{row}</Animated.View>;
              }}
            />
            {showJump ? (
              <Animated.View entering={reduced ? undefined : ZoomIn.springify().damping(16)} exiting={reduced ? undefined : FadeOut.duration(140)} style={{ position: 'absolute', bottom: space.xs, alignSelf: 'center' }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Jump to the end"
                hitSlop={4}
                onPress={() => {
                  haptics.tap();
                  listRef.current?.scrollToEnd({ animated: true });
                }}
                style={({ pressed }) => ({ width: size.iconButton, height: size.iconButton, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.92 : 1 }] })}>
                <GlassSurface fill="glass" interactive style={{ width: 38, height: 38, borderRadius: radius.capsule, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="scrollDown" size={18} />
                </GlassSurface>
              </Pressable>
              </Animated.View>
            ) : null}
          </Animated.View>
        ) : null}
        {detail ? (
          <Animated.View style={[{ paddingHorizontal: readableInset(paneWidth, 14), paddingTop: space.xs, gap: space.xs }, composerPad]}>
            {child ? <RoleBanner role={detail.thread.role?.name ?? null} parent={detail.thread.parent ?? null} /> : null}
            {leading ? <TeamStrip threadId={threadId} detail={detail} onOpen={() => setSetting('panel')} /> : null}
            <ThreadActivity threadId={threadId} agent={agent} live={live} asking={asking} startedAt={last?.startedAt} hideChildren={leading} />
            {next ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.xs, paddingHorizontal: space.xxs }}>
                <ComposerChip
                  label={`Agent and model, ${choice ? modelTitle(agents, choice) : agent}`}
                  text={choice ? modelTitle(agents, choice) : agent}
                  leading={<AgentLogo engine={next.engine} size={18} />}
                  onPress={() => setSetting('agent')}
                />
                {choice && hasTuning(chosenModel) ? (
                  <ComposerChip label={`Thinking and context, ${tuningLabel(choice, chosenModel) || 'Default'}`} text={tuningLabel(choice, chosenModel) || 'Thinking'} onPress={() => setSetting('tuning')} />
                ) : null}
                <ComposerChip label={`Permissions, ${modeTitle}`} text={modeTitle} leading={<Icon name="ask" size={13} color={colors.mu} />} onPress={() => setSetting('mode')} />
                {teamShown ? <TeamChip value={team} roles={roleList} onPress={() => setSetting('team')} /> : null}
                {ensembleSkills.data ? <SkillsChip value={next.threadSkills ?? null} onPress={() => setSetting('skills')} /> : null}
              </ScrollView>
            ) : null}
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
      <ChangesSheet files={changed.value} visible={changed.visible} onClose={changed.close} />
      <ModelPickerSheet
        visible={setting === 'agent'}
        agents={agents}
        value={choice}
        subtitle="For your next messages in this thread"
        onPick={(picked) => picked && pickAgent(picked)}
        onClose={() => setSetting(null)}
      />
      {choice ? <EffortSheet visible={setting === 'tuning'} value={choice} model={chosenModel} subtitle={chosenModel?.label} onChange={pickAgent} onClose={() => setSetting(null)} /> : null}
      <ChoiceSheet visible={setting === 'mode'} title="How the agent may act" subtitle="For your next messages in this thread" onClose={() => setSetting(null)}>
        {MODES.map((row, index) => (
          <ChoiceRow
            key={row.id}
            first={index === 0}
            title={row.title}
            detail={row.text}
            selected={next?.mode === row.id}
            onPress={() => {
              haptics.select();
              change({ mode: row.id as RunMode });
              setSetting(null);
            }}
          />
        ))}
      </ChoiceSheet>
      <TeamSheet visible={setting === 'team'} value={team} roles={roleList} scope="thread" loading={roles.isPending} onChange={(picked) => change({ team: picked })} onClose={() => setSetting(null)} />
      <SkillsSheet visible={setting === 'skills'} value={next?.threadSkills ?? null} scope="thread" onChange={(picked) => change({ threadSkills: picked })} onClose={() => setSetting(null)} />
      <TeamPanelSheet visible={setting === 'panel'} detail={detail} leadName={teamLead(detail?.thread.team, roleList)?.name ?? null} onClose={() => setSetting(null)} />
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
      return <AskCard key={item.view.ask.id} view={item.view} agent={item.by ?? agent} onAnswer={(input) => onAnswer(item.view.ask.id, input)} />;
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

/** Only the newest rows rise in: a row further up that turns up later (an older page, a re-read) just shows. */
const ARRIVES_WITHIN = 4;

/**
 * The rows that rise in when they arrive: your message while it is sending, a step of the run, a question, a
 * change, a note. Not a reply's words, which stream in already and are swapped for the whole answer when the turn
 * ends; nor a saved copy of your message or a finished run's row, which only stand in for rows already shown.
 */
function rises(item: ChatItem): boolean {
  if (item.type === 'me') return item.pending;
  if (item.type === 'trace') return item.steps !== null;
  return item.type !== 'reply';
}
