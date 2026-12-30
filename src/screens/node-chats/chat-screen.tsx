import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams, useNavigation } from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { ActivityIndicator, Alert, FlatList, Linking, Pressable, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent, type TextInput } from 'react-native';
import Reanimated, { FadeInDown, FadeOut, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { config } from '@/api/config';
import { nodeCardsQuery, nodeCardUrl } from '@/api/hub/decisions-node';
import { DEFAULT_REACTIONS, faceOf, useNodeBootstrap, type NodeRoom } from '@/api/node/bootstrap';
import { useLocalAnswers, waitsOnOwner, withLocalAnswer } from '@/api/node/approvals-decide';
import { newClientId } from '@/api/node/messages-cache';
import { useWatchRoom } from '@/api/node/presence';
import { useNodeStream, useStreamDown } from '@/api/node/stream-health';
import { fileRecordFrom } from '@/api/node/messages-files';
import { messageFiles, messagePreview, messageTools, reactionsOf, replyOf, turnOf, type ChatMessage, type MessageFile, type MessageTool, type ReplyTo } from '@/api/node/messages-schema';
import {
  retryInput,
  useDeleteMessage,
  useDiscardLocal,
  useMarkRead,
  usePin,
  useReact,
  useRoomDrafts,
  useRoomMessages,
  useRoomStatuses,
  useSendMessage,
  useStopRoom,
} from '@/api/node/messages';
import { readableInset } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import { useOpenFile } from '@/screens/more/open-file';
import { Composer } from '@/components/composer';
import { ErrorState } from '@/components/error-state';
import { GlassSurface } from '@/components/glass-surface';
import { HeaderCapsule } from '@/components/header-capsule';
import { useHeaderOverlap } from '@/components/header-overlap';
import { Icon } from '@/components/icon';
import { KeyboardRoom } from '@/components/keyboard-room';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { useSheetState } from '@/components/use-sheet-state';
import { MemberCluster } from '@/components/member-cluster';
import { usePaneWidth } from '@/components/split-view';
import { colors, radius, size, space } from '@/theme';
import { chatTint } from '@/theme/tokens';
import { haptics } from '@/utils/haptics';

import { useActionSheet } from './action-sheet';
import { AskStrip } from './ask-strip';
import { waitingAsks } from './ask-strip-model';
import { AttachmentRow, useAttachments } from './attachments';
import { crewSubtitle } from './chat-list';
import { FOLLOW_WITHIN, indexOfMessage, newestFirst, showsJump } from './chat-scroll';
import { ChatFace } from './face';
import { ChatContext, type ChatContextValue } from './chat-context';
import { ReplyChip, StreamDownLine, TimelineRow } from './message-items';
import type { MenuAction } from './message-menu-types';
import { ModelChip } from './model-chip';
import { buildTimeline, cardsIn, liveItems, replyExpectedFrom, type NodeInfo, type TimelineItem } from './timeline';
import { NodeTraceSheet, toolSteps, toolsLabel, type NodeTrace } from './trace';

/** What a new direct chat or crew offers to say first (the web's suggestions). */
const SUGGESTIONS = {
  dm: ['What’s on my plate today?', 'Add a task to review the onboarding flow next Monday', 'Make a page with notes from what I tell you next', 'Fix the failing tests in my repo on my laptop'],
  crew: ['Plan the login page and hand out the work', '@tester check the signup flow and file bugs', '@docs update the README for the new release'],
} as const;

/**
 * A card waiting for you that only the web answers (a secret, a sign-in, an
 * administrator password, captures to look at): the Node chat on the web,
 * at that card. Every other card is answered in place.
 */
async function openApproval(client: QueryClient, message: ChatMessage) {
  const cards = await client.fetchQuery({ ...nodeCardsQuery(), staleTime: 5 * 60_000 }).catch(() => null);
  const url = nodeCardUrl({ id: message.id, roomId: message.roomId }, cards?.nodeUrl);
  if (url) void Linking.openURL(url).catch(() => undefined);
  else Alert.alert('Answer it in Ensemble Node', 'Open this chat in Ensemble Node on the web to answer it.');
}

function nodeInfos(members: NodeRoom['members'] | undefined): Map<string, NodeInfo> {
  const map = new Map<string, NodeInfo>();
  for (const member of members ?? []) {
    if (member.kind === 'node') map.set(member.node.id, { id: member.node.id, name: member.node.name, handle: member.handle, face: faceOf(member.node.avatar) });
  }
  return map;
}

/**
 * A chat with one node, or with a crew (design/04-node/03 to 10 and 15).
 * Messages stream in from the Node events; you can reply, react, copy, pin,
 * see a turn's trace, delete your own, attach photos and files, and stop
 * the replies being written. Documents open only through the system.
 */
export function ChatScreen({ roomId }: { roomId: string }) {
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  // iPad: the messages and the composer keep a readable width, centred in the pane.
  const paneWidth = usePaneWidth();
  const boot = useNodeBootstrap();
  const rooms = boot.data?.rooms;
  const room = useMemo(() => rooms?.find((row) => row.id === roomId), [rooms, roomId]);
  const meId = boot.data?.me.id ?? '';
  const verified = boot.data?.me.verified ?? true;
  const myNodes = useMemo(() => new Set(boot.data?.nodes.map((node) => node.id) ?? []), [boot.data?.nodes]);
  // Keyed on the room: structural sharing keeps it the same while a refetch changes nothing about it.
  const nodes = useMemo(() => nodeInfos(room?.members), [room?.members]);
  const nodesByHandle = useMemo(() => new Map([...nodes.values()].map((node) => [node.handle.toLowerCase(), node])), [nodes]);
  const dmNode = room?.kind === 'dm' ? [...nodes.values()][0] : undefined;
  const dmRole = boot.data?.nodes.find((node) => node.id === dmNode?.id)?.role ?? null;
  const limits = boot.data?.limits;
  const reactionSet = useMemo(() => (limits?.reactions?.length ? limits.reactions : [...DEFAULT_REACTIONS]), [limits]);

  const messages = useRoomMessages(roomId);
  // While this chat is in front and the app is active, what its nodes ask holds its urgent alert a minute (it is in Needs me at once).
  useWatchRoom(roomId);
  const send = useSendMessage(roomId);
  const markRead = useMarkRead(roomId);
  const react = useReact(roomId);
  const pin = usePin(roomId);
  const remove = useDeleteMessage(roomId);
  const discardLocal = useDiscardLocal(roomId);
  const attachments = useAttachments();
  const restoreFiles = attachments.restore;
  const sheet = useActionSheet();
  const showSheet = sheet.show;
  // `mutate` keeps its identity; the mutation objects do not, so the chat context depends on these.
  const sendMessage = send.mutate;
  const reactTo = react.mutate;
  const setPin = pin.mutate;
  const deleteMessage = remove.mutate;
  const readUpTo = markRead.mutate;

  const list = messages.data?.messages;

  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const headerHeight = useHeaderOverlap();
  const bottom = Math.max(insets.bottom, space.md);
  const listRef = useRef<FlatList<TimelineItem>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<(ReplyTo & { who: string }) | null>(null);
  const trace = useSheetState<NodeTrace>();
  const openTraceSheet = trace.open;

  // Read up to the newest message whenever one arrives while the chat is open.
  const newest = useMemo(() => [...(list ?? [])].reverse().find((row) => !row.local)?.seq ?? 0, [list]);
  const readTo = useRef(0);
  useEffect(() => {
    if (!newest || newest <= readTo.current) return;
    readTo.current = newest;
    readUpTo(newest);
  }, [newest, readUpTo]);

  // Opened at a message (from Search, or a pin on the profile): the list scrolls there, then forgets it.
  // Only once this screen is in front again: a pin picked on the profile comes back to this chat.
  const inFront = useIsFocused();
  // This screen's own params: by the time a scroll has run, another screen may be in front.
  const navigation = useNavigation();
  const clearFocus = useCallback(() => navigation.setParams({ focus: undefined } as never), [navigation]);

  const takeReady = attachments.takeReady;
  const readyCount = attachments.ready.length;
  // Who answers what I send here: their working line shows the moment it goes (DESIGN_SPEC §4.2).
  // Only what the router reads: a bootstrap refetch on each message changes the room's counts, not these.
  const roomKind = room?.kind;
  const roomMembers = room?.members;
  const roomLeads = room?.leadNodeIds;
  const expectFrom = useCallback(
    (body: string) => (roomKind && roomMembers && roomLeads ? replyExpectedFrom({ kind: roomKind, members: roomMembers, leadNodeIds: roomLeads }, body) : null),
    [roomKind, roomMembers, roomLeads],
  );
  // The messages laid out. Replies still streaming are added by the list itself, so a new word re-renders only that.
  const messageItems = useMemo(() => buildTimeline(list ?? [], [], nodes, meId, undefined, expectFrom), [list, nodes, meId, expectFrom]);
  // The questions waiting for me here: the strip above the composer takes the chat to each.
  const answeredHere = useLocalAnswers((s) => s.byCard);
  const asks = useMemo(() => waitingAsks(messageItems, meId, answeredHere), [messageItems, meId, answeredHere]);
  const submit = useCallback(
    (body: string) => {
      if (!body && !readyCount) return;
      sendMessage({ meId, body, clientId: newClientId(), replyTo: replyTo ? { id: replyTo.id, handle: replyTo.handle, excerpt: replyTo.excerpt, authorKind: replyTo.authorKind } : null, files: takeReady(), expect: expectFrom(body) });
      // The composer leaves controlled text to the screen. A failed send keeps its words in the list, with Retry.
      setText('');
      setReplyTo(null);
      // The list is inverted: offset 0 is the newest message.
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    },
    [meId, readyCount, replyTo, sendMessage, takeReady, setReplyTo, setText, expectFrom],
  );

  // Files open as in the Files screen: Quick Look, Save to Files, Share; Markdown and code in the view-only sheet.
  const { open: openRecord } = useOpenFile();
  const openFile = useCallback((file: MessageFile) => openRecord(fileRecordFrom(file)), [openRecord]);

  /** A reply's tools in the trace sheet; the turn's line at its foot when the node is yours. */
  const openTrace = useCallback(
    (message: ChatMessage | null, tools: readonly MessageTool[], live: boolean, draftId?: string) => {
      const own = message?.authorNodeId ? myNodes.has(message.authorNodeId) : false;
      openTraceSheet({ title: toolsLabel(tools, live).text, steps: toolSteps(tools, live), turnId: message && own ? turnOf(message) : null, draftId });
    },
    [myNodes, openTraceSheet],
  );

  const menuFor = useCallback(
    (message: ChatMessage) => {
      const mine = message.authorKind === 'human' && message.authorAccountId === meId;
      const pinned = room?.pinned.includes(message.id) ?? false;
      const turnId = turnOf(message);
      const actions: MenuAction[] = [
        {
          key: 'reply',
          label: 'Reply',
          icon: 'reply',
          onPress: () => {
            const node = message.authorNodeId ? nodes.get(message.authorNodeId) : undefined;
            setReplyTo({ id: message.id, handle: node?.handle ?? null, excerpt: messagePreview(message).slice(0, 160), authorKind: message.authorKind, who: mine ? 'yourself' : (node?.name ?? 'this message') });
            setTimeout(() => inputRef.current?.focus(), 300);
          },
        },
      ];
      if (message.body) {
        actions.push({
          key: 'copy',
          label: 'Copy',
          icon: 'copy',
          onPress: () => {
            void Clipboard.setStringAsync(message.body);
            haptics.success();
          },
        });
      }
      // Only messages everyone here can read can be pinned.
      if (!message.private) {
        actions.push({
          key: pinned ? 'unpin' : 'pin',
          label: pinned ? 'Unpin' : 'Pin',
          icon: pinned ? 'unpin' : 'pin',
          onPress: () =>
            setPin(
              { messageId: message.id, pinned: !pinned },
              {
                onSuccess: () => haptics.success(),
                onError: (error) => Alert.alert("Couldn't pin that", error instanceof Error ? error.message : 'Try again.'),
              },
            ),
        });
      }
      // A reply's steps, in the trace sheet after the menu has gone (its turn's line too when the node is mine).
      if (message.authorKind === 'node' && (messageTools(message).length > 0 || (message.authorNodeId && myNodes.has(message.authorNodeId) && turnId))) {
        actions.push({
          key: 'trace',
          label: 'Show steps',
          icon: 'steps',
          onPress: () => setTimeout(() => openTrace(message, messageTools(message), false), MODAL_SWAP_MS),
        });
      }
      if (mine && message.kind === 'text') {
        actions.push({
          key: 'delete',
          label: 'Delete',
          icon: 'trash',
          destructive: true,
          onPress: () =>
            Alert.alert('Delete this message?', 'Its text and files go for everyone here. A line says it was deleted.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: () =>
                  deleteMessage(message, {
                    onSuccess: () => haptics.success(),
                    onError: (error) => Alert.alert("Couldn't delete it", error instanceof Error ? error.message : 'Try again.'),
                  }),
              },
            ]),
        });
      }
      const reacted = new Set(reactionsOf(message).flatMap((row) => (row.accounts.includes(meId) ? [row.emoji] : [])));
      return { actions, reactions: reactionSet.map((emoji) => ({ emoji, mine: reacted.has(emoji) })) };
    },
    [deleteMessage, meId, myNodes, nodes, openTrace, reactionSet, room?.pinned, setPin, setReplyTo],
  );

  const crew = room?.kind === 'crew';
  // The chat tint: a direct chat's node colour, a crew's Satin Gold (DESIGN_SPEC §2.1).
  const tint = crew ? colors.gold : chatTint(dmNode?.face);
  const context: ChatContextValue = useMemo(
    () => ({
      meId,
      roomId,
      crew,
      tint,
      nodes,
      nodesByHandle,
      menuFor,
      onReact: (message, emoji) => {
        haptics.select();
        reactTo({ message, emoji, meId }, { onError: (error) => Alert.alert("Couldn't react", error instanceof Error ? error.message : 'Try again.') });
      },
      onOpenTrace: openTrace,
      onOpenFile: (_message, file) => openFile(file),
      onOpenImages: (_message, files) => {
        if (files.length === 1) openFile(files[0]!);
        else showSheet({ title: `${files.length} images`, options: files.map((file) => ({ label: file.name, onPress: () => openFile(file) })) });
      },
      onRetry: (message) => {
        const input = retryInput(message);
        if (input) sendMessage({ ...input, meId, expect: expectFrom(input.body) });
      },
      onEdit: (message) => {
        if (message.clientId) discardLocal(message.clientId);
        setText(message.body);
        const quoted = replyOf(message);
        if (quoted) setReplyTo({ ...quoted, who: quoted.handle ? `@${quoted.handle}` : 'yourself' });
        restoreFiles(messageFiles(message));
        setTimeout(() => inputRef.current?.focus(), 100);
      },
      // The message itself again, files and quote too, as a new message: not what waits in the composer now.
      onSendAgain: (message) => sendMessage({ meId, body: message.body, clientId: newClientId(), replyTo: replyOf(message), files: messageFiles(message), expect: expectFrom(message.body) }),
      onLink: (href) => void Linking.openURL(href).catch(() => undefined),
      onOpenApproval: (message) => void openApproval(client, message),
      // The list scrolls to it as it does for a message opened from Search.
      onShowMessage: (messageId) => navigation.setParams({ focus: messageId } as never),
    }),
    [client, meId, roomId, crew, tint, nodes, menuFor, navigation, nodesByHandle, openFile, openTrace, reactTo, sendMessage, showSheet, expectFrom, discardLocal, setText, setReplyTo, restoreFiles],
  );

  function openProfile() {
    if (!room) return;
    if (room.kind === 'crew') router.push({ pathname: '/node/crew/[roomId]', params: { roomId: room.id } });
    else if (dmNode) router.push({ pathname: '/node/node-profile/[nodeId]', params: { nodeId: dmNode.id } });
  }

  // The header says when a node here works or waits on me (DESIGN_SPEC §8.1), else who it is.
  const roomStatuses = useRoomStatuses(roomId);
  // The Node stream has been down a while: replies cannot arrive (mock mode has no stream).
  const streamDown = useStreamDown() && !config.useMocks;
  const headerStatus = roomStatuses.some((row) => row.state === 'waiting') ? 'Needs you' : roomStatuses.some((row) => row.state === 'thinking') ? 'Working…' : null;
  const header = room ? (
    <HeaderCapsule
      title={crew ? (room.title ?? 'Crew') : (dmNode?.name ?? room.title ?? 'Chat')}
      subtitle={headerStatus ?? (crew ? crewSubtitle(room) : dmNode ? `@${dmNode.handle} · ${dmRole ?? 'node'}` : ' ')}
      leading={
        crew ? (
          <MemberCluster members={[...nodes.values()].map((node) => ({ id: node.id, appearance: node.face, name: node.name }))} size={40} faceSize={24} />
        ) : (
          <ChatFace appearance={dmNode?.face} size={34} />
        )
      }
      onPress={openProfile}
      accessibilityHint={crew ? 'Opens the crew profile' : 'Opens the node profile'}
      rightButtons={0}
    />
  ) : null;

  const placeholder = crew ? 'Message the crew' : `Message ${dmNode?.name ?? room?.title ?? ''}`.trim();
  // A failed refetch keeps what was loaded on screen; only a first load that failed shows the error.
  const failed = (boot.isError && !boot.data) || (messages.isError && !messages.data);

  return (
    <ChatContext.Provider value={context}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {/* No ••• here: the capsule opens the profile, which holds what the chat's menu did (pinned messages too). */}
        <Stack.Screen options={{ headerTitle: () => header, headerTitleAlign: 'center' }} />
        {/* Under the keyboard the composer's own bottom inset is covered: the keyboard's height less that, plus a small gap. */}
        <KeyboardRoom offset={space.sm - bottom}>
          <View style={{ flex: 1 }}>
            {failed ? (
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <ErrorState title="Couldn't load this chat" onRetry={() => void Promise.allSettled([boot.refetch(), messages.refetch()])} />
              </View>
            ) : boot.data && !room ? (
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <ErrorState title="This chat is not here" body="It may have been deleted, or you left it." />
              </View>
            ) : !messages.data || !room ? (
              <ChatLoading top={headerHeight} />
            ) : (
              <ChatList
                roomId={roomId}
                messageItems={messageItems}
                nodes={nodes}
                listRef={listRef}
                top={headerHeight}
                focusId={inFront ? focus : undefined}
                onFocused={clearFocus}
                hasOlder={messages.data.hasOlder}
                loadingOlder={messages.loadingOlder}
                onLoadOlder={messages.loadOlder}
                empty={<EmptyChat room={room} node={dmNode} role={dmRole} top={headerHeight} disabled={!verified} onPick={submit} />}
              />
            )}
          </View>
          <View style={{ paddingHorizontal: readableInset(paneWidth, 12), paddingTop: 6, paddingBottom: bottom }}>
            {!verified ? (
              <AppText variant="caption" style={{ textAlign: 'center', marginBottom: 8 }}>
                Verify your email in Ensemble to talk to nodes.
              </AppText>
            ) : null}
            {/* Questions waiting for me here (P6): the strip takes the chat to each. */}
            <AskStrip asks={asks} nodes={nodes} roomId={roomId} meId={meId} />
            {streamDown ? <StreamDownLine onRetry={() => useNodeStream.getState().retry()} /> : null}
            <ChatComposer
              roomId={roomId}
              placeholder={placeholder}
              text={text}
              onChangeText={setText}
              onSend={submit}
              canSendEmpty={readyCount > 0}
              sendDisabled={attachments.uploading || !verified}
              sendDisabledReason={attachments.uploading ? 'Waiting for uploads' : undefined}
              tint={tint}
              inputRef={inputRef}
              header={
                replyTo || attachments.items.length ? (
                  <>
                    {replyTo ? <ReplyChip title={`Replying to ${replyTo.who}`} excerpt={replyTo.excerpt} onClose={() => setReplyTo(null)} /> : null}
                    {attachments.items.length ? <AttachmentRow items={attachments.items} onRemove={attachments.remove} onRetry={attachments.retry} /> : null}
                  </>
                ) : null
              }
              accessory={!crew && dmNode ? <ModelChip nodeId={dmNode.id} /> : null}
              onAttach={() => {
                if (attachments.full) {
                  Alert.alert('Eight files at most', 'A message can carry up to eight files.');
                  return;
                }
                showSheet({
                  options: [
                    { label: 'Attach files', onPress: () => void attachments.pickFiles() },
                    { label: 'Photo library', onPress: () => void attachments.pickPhotos() },
                    { label: 'Take photo', onPress: () => void attachments.takePhoto() },
                  ],
                });
              }}
            />
          </View>
        </KeyboardRoom>
        {sheet.element}
        <NodeTraceSheet roomId={roomId} trace={trace.value} visible={trace.visible} onClose={trace.close} />
      </View>
    </ChatContext.Provider>
  );
}

/**
 * The conversation: the laid-out messages, then the replies still being
 * written. It reads the drafts itself, so a streaming word re-renders only
 * the draft's row.
 *
 * An inverted `FlatList`: the newest message is item 0 at the bottom. Its
 * rows are laid out one after another (not placed at measured positions),
 * so a row that grows pushes the rows before it up instead of drawing over
 * them. A reply growing at the bottom keeps you on its newest words; when
 * you have scrolled up, `maintainVisibleContentPosition` keeps what you read
 * still while messages arrive or grow below it.
 */
function ChatList({
  roomId,
  messageItems,
  nodes,
  listRef,
  top,
  focusId,
  onFocused,
  hasOlder,
  loadingOlder,
  onLoadOlder,
  empty,
}: {
  roomId: string;
  messageItems: TimelineItem[];
  nodes: ReadonlyMap<string, NodeInfo>;
  listRef: RefObject<FlatList<TimelineItem> | null>;
  top: number;
  /** A message to show (from Search or a pin); `onFocused` once it is shown or cannot be found. */
  focusId: string | undefined;
  onFocused: () => void;
  hasOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => Promise<void>;
  empty: ReactNode;
}) {
  const paneWidth = usePaneWidth();
  const drafts = useRoomDrafts(roomId);
  const statuses = useRoomStatuses(roomId);
  const reconnecting = useStreamDown() && !config.useMocks;
  const localAnswers = useLocalAnswers((s) => s.byCard);
  const cards = useMemo(() => cardsIn(messageItems), [messageItems]);
  const items = useMemo(() => {
    // A card answered (here or anywhere) frees the node waiting on it, before the server says it works again.
    const cardOpen = (cardId: string) => {
      const card = cards.get(cardId);
      // Waiting as Ensemble's Needs me counts it: a card being carried out frees the node.
      return !card || waitsOnOwner(withLocalAnswer(card.data, localAnswers[cardId]));
    };
    return newestFirst(messageItems, liveItems(drafts, statuses, nodes, cardOpen, reconnecting));
  }, [messageItems, drafts, statuses, nodes, cards, localAnswers, reconnecting]);
  const [showJump, setShowJump] = useState(false);
  const jumpShown = useRef(false);
  // Rows on screen when the chat opened stay still; a message sent or arriving after that rises into place.
  const [known] = useState(() => new Set(items.map(keyOf)));
  const renderItem = useCallback(({ item, index }: { item: TimelineItem; index: number }) => {
    const fresh = index < ARRIVES_WITHIN && RISES.has(item.type) && !known.has(item.key);
    known.add(item.key);
    if (!fresh) return <TimelineRow item={item} />;
    return (
      <Reanimated.View entering={item.type === 'own' ? FadeInDown.springify().damping(18).stiffness(180) : FadeInDown.duration(260)}>
        <TimelineRow item={item} />
      </Reanimated.View>
    );
  }, [known]);

  // Scroll to the message asked for. One not loaded yet is looked for a few pages back.
  const focused = useRef<string | null>(null);
  /** The message being scrolled to, so a retry finds it again if rows arrived meanwhile. */
  const target = useRef<string | null>(null);
  const indexRetries = useRef(0);
  const pagesLooked = useRef(0);
  // Not cancelled by a new streamed word: a reply being written changes `items` many times a second.
  const focusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(items);
  useEffect(() => {
    latest.current = items;
  }, [items]);
  useEffect(() => () => clearTimeout(focusTimer.current), []);
  useEffect(() => {
    if (!focusId) {
      // Left before the scroll ran: the param stays, so it runs when the chat is in front again.
      clearTimeout(focusTimer.current);
      focused.current = null;
      pagesLooked.current = 0;
      return;
    }
    if (focused.current === focusId || loadingOlder) return;
    const index = indexOfMessage(items, focusId);
    if (index >= 0) {
      focused.current = focusId;
      target.current = focusId;
      indexRetries.current = 0;
      // After the screen's own transition (back from the profile, or in from Search) has settled.
      clearTimeout(focusTimer.current);
      focusTimer.current = setTimeout(() => {
        // Rows may have arrived meanwhile: look it up again.
        const now = indexOfMessage(latest.current, focusId);
        if (now >= 0) listRef.current?.scrollToIndex({ index: now, animated: true, viewPosition: 0.5 });
        onFocused();
      }, FOCUS_AFTER_MS);
    } else if (hasOlder && pagesLooked.current < 5) {
      pagesLooked.current += 1;
      void onLoadOlder();
    } else {
      focused.current = focusId;
      onFocused();
      Alert.alert("Couldn't show that message", 'It is further back in this chat than the phone loads, or it is not shown on the phone.');
    }
  }, [focusId, items, hasOlder, loadingOlder, onLoadOlder, onFocused, listRef]);

  // A row far from the window has not been measured: scroll near it, then to it.
  const onScrollToIndexFailed = useCallback(
    (info: { index: number; averageItemLength: number }) => {
      if (indexRetries.current >= 3) {
        indexRetries.current = 0;
        return;
      }
      indexRetries.current += 1;
      listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
      setTimeout(() => {
        const index = target.current ? indexOfMessage(latest.current, target.current) : info.index;
        if (index >= 0) listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
      }, 120);
    },
    [listRef],
  );

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    // Inverted: the offset is the distance from the newest message.
    const show = showsJump(event.nativeEvent.contentOffset.y);
    if (show === jumpShown.current) return;
    jumpShown.current = show;
    setShowJump(show);
  }, []);

  if (!items.length) return <>{empty}</>;

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        ref={listRef}
        inverted
        data={items}
        keyExtractor={keyOf}
        renderItem={renderItem}
        // Keeps what you read still while rows arrive or grow below it, and follows the newest words near the bottom.
        maintainVisibleContentPosition={process.env.EXPO_OS === 'web' ? undefined : { minIndexForVisible: 0, autoscrollToTopThreshold: FOLLOW_WITHIN }}
        onScrollToIndexFailed={onScrollToIndexFailed}
        onEndReached={() => void onLoadOlder()}
        onEndReachedThreshold={0.5}
        onScroll={onScroll}
        scrollEventThrottle={64}
        // Rows with Markdown are not cheap: render a few at a time, a little ahead of the screen.
        initialNumToRender={10}
        maxToRenderPerBatch={4}
        updateCellsBatchingPeriod={60}
        windowSize={9}
        removeClippedSubviews={false}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="never"
        // Inverted: paddingTop is under the newest message, paddingBottom is the room for the header at the top.
        contentContainerStyle={{ paddingTop: space.lg, paddingBottom: top + 6, paddingHorizontal: readableInset(paneWidth, space.lg) }}
        // Inverted: the footer is drawn at the top, above the oldest message.
        ListFooterComponent={loadingOlder ? <ActivityIndicator color={colors.mu} style={{ paddingVertical: space.md }} /> : undefined}
      />
      {showJump ? (
        <Reanimated.View entering={ZoomIn.springify().damping(16)} exiting={FadeOut.duration(140)} style={{ position: 'absolute', bottom: 6, alignSelf: 'center' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Jump to the latest message"
            hitSlop={4}
            onPress={() => {
              haptics.tap();
              listRef.current?.scrollToOffset({ offset: 0, animated: true });
            }}
            style={({ pressed }) => ({ width: size.iconButton, height: size.iconButton, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.92 : 1 }] })}>
            <GlassSurface fill="glass" interactive style={{ width: 38, height: 38, borderRadius: radius.capsule, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="scrollDown" size={18} />
            </GlassSurface>
          </Pressable>
        </Reanimated.View>
      ) : null}
    </View>
  );
}

/** One sheet closes before the next opens (iOS presents one at a time). */
const MODAL_SWAP_MS = 350;

/** How long a chat waits before scrolling to a message it was opened at: a push or pop transition. */
const FOCUS_AFTER_MS = 350;

const keyOf = (item: TimelineItem) => item.key;

/** Rows that rise into place when they arrive while the chat is open (a node's reply grows in its draft instead). */
const RISES: ReadonlySet<TimelineItem['type']> = new Set(['own', 'approval', 'files', 'failed', 'system']);
/** Only the newest rows rise: an older page loaded at the top comes in still. */
const ARRIVES_WITHIN = 3;

/**
 * The composer (DESIGN_SPEC §7): Send in the chat tint, Stop (ink, a square) while a node here works and the
 * field is empty; typed words while it works go as a message it reads next. It reads the drafts itself.
 */
function ChatComposer({
  roomId,
  placeholder,
  text,
  onChangeText,
  onSend,
  canSendEmpty,
  sendDisabled,
  sendDisabledReason,
  tint,
  inputRef,
  header,
  accessory,
  onAttach,
}: {
  roomId: string;
  placeholder: string;
  text: string;
  onChangeText: (text: string) => void;
  onSend: (text: string) => void;
  canSendEmpty: boolean;
  sendDisabled: boolean;
  sendDisabledReason?: string;
  tint: string;
  inputRef: RefObject<ComponentRef<typeof TextInput> | null>;
  header: ReactNode;
  accessory: ReactNode;
  onAttach: () => void;
}) {
  const drafts = useRoomDrafts(roomId);
  const statuses = useRoomStatuses(roomId);
  const stop = useStopRoom(roomId);
  const running = drafts.some((draft) => draft.endedAt === undefined) || statuses.some((status) => status.state === 'thinking');
  return (
    <Composer
      variant="node"
      tint={tint}
      placeholder={placeholder}
      value={text}
      onChangeText={onChangeText}
      onSend={onSend}
      canSendEmpty={canSendEmpty}
      sendDisabled={sendDisabled}
      sendDisabledReason={sendDisabledReason}
      running={running}
      sendWhileRunning
      onStop={() => stop.mutate(undefined, { onError: (error) => Alert.alert("Couldn't stop", error instanceof Error ? error.message : 'Try again.') })}
      onAttach={onAttach}
      idleIcon="send"
      inputRef={inputRef}
      header={header}
      accessory={accessory}
    />
  );
}

function EmptyChat({ room, node, role, top, disabled, onPick }: { room: NodeRoom; node: NodeInfo | undefined; role: string | null; top: number; disabled: boolean; onPick: (text: string) => void }) {
  const crew = room.kind === 'crew';
  const suggestions = crew ? SUGGESTIONS.crew : SUGGESTIONS.dm;
  // Scrolls when the keyboard leaves less room than the face and the suggestions need.
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ flexGrow: 1, paddingTop: top + 64, paddingBottom: space.lg, alignItems: 'center', paddingHorizontal: space.xxl }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      contentInsetAdjustmentBehavior="never">
      {crew ? (
        <MemberCluster members={room.members.flatMap((member) => (member.kind === 'node' ? [{ id: member.node.id, appearance: faceOf(member.node.avatar), name: member.node.name }] : []))} size={96} faceSize={56} />
      ) : (
        <ChatFace appearance={node?.face} size={96} />
      )}
      <AppText variant="title" accessibilityRole="header" style={{ marginTop: 22, textAlign: 'center' }}>
        {crew ? `Welcome to ${room.title ?? 'your crew'}` : `Say hi to ${node?.name ?? 'your node'}`}
      </AppText>
      <AppText variant="callout" style={{ color: colors.mu, marginTop: 6, textAlign: 'center' }}>
        {crew ? 'Your team, in one conversation.' : (role ?? '')}
      </AppText>
      <View style={{ marginTop: 22, gap: 9, alignItems: 'center', alignSelf: 'stretch' }}>
        {suggestions.map((suggestion, index) => (
          <Reanimated.View key={suggestion} entering={FadeInDown.delay(120 + index * 60).duration(280)} style={{ alignSelf: 'center', maxWidth: 320 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Sends this message"
              disabled={disabled}
              onPress={() => {
                haptics.tap();
                onPick(suggestion);
              }}
              style={({ pressed }) => ({
                transform: [{ scale: pressed ? 0.97 : 1 }],
                minHeight: 38,
                paddingHorizontal: 18,
                paddingVertical: 9,
                borderRadius: radius.pin,
                borderCurve: 'continuous',
                borderWidth: 1,
                borderColor: colors.line,
                backgroundColor: pressed ? colors.s2 : colors.s1,
                opacity: disabled ? 0.5 : 1,
                justifyContent: 'center',
              })}>
              <AppText variant="property" style={{ color: colors.tx2, textAlign: 'center' }}>
                {suggestion}
              </AppText>
            </Pressable>
          </Reanimated.View>
        ))}
      </View>
    </ScrollView>
  );
}

function ChatLoading({ top }: { top: number }) {
  return (
    <View accessibilityLabel="Loading messages" style={{ flex: 1, justifyContent: 'flex-end', paddingTop: top, paddingHorizontal: space.lg, paddingBottom: space.lg, gap: 14 }}>
      <View style={{ alignSelf: 'flex-end', width: '62%' }}>
        <LoadingSkeleton height={64} radius={radius.xl} />
      </View>
      <LoadingSkeleton height={14} width={120} />
      <LoadingSkeleton height={150} radius={radius.xl} />
      <View style={{ alignSelf: 'flex-end', width: '45%' }}>
        <LoadingSkeleton height={44} radius={radius.xl} />
      </View>
    </View>
  );
}
