import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, View, type NativeScrollEvent, type NativeSyntheticEvent, type TextInput } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { nodeCardsQuery, nodeCardUrl } from '@/api/hub/decisions-node';
import { DEFAULT_REACTIONS, faceOf, useNodeBootstrap, type NodeRoom } from '@/api/node/bootstrap';
import { newClientId } from '@/api/node/messages-cache';
import { fileRecordFrom } from '@/api/node/messages-files';
import { isDeleted, messagePreview, reactionsOf, turnOf, type ChatMessage, type MessageFile, type ReplyTo } from '@/api/node/messages-schema';
import {
  fetchTurnTrace,
  retryInput,
  traceSummary,
  useDeleteMessage,
  useMarkRead,
  usePin,
  usePins,
  useReact,
  useRoomDrafts,
  useRoomMessages,
  useSendMessage,
  useStopRoom,
} from '@/api/node/messages';
import { AppText } from '@/components/app-text';
import { useOpenFile } from '@/screens/more/open-file';
import { Composer } from '@/components/composer';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { GlassSurface } from '@/components/glass-surface';
import { HeaderCapsule } from '@/components/header-capsule';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { MemberCluster } from '@/components/member-cluster';
import { colors, radius, size, space } from '@/theme';

import { useActionSheet } from './action-sheet';
import { AttachmentRow, useAttachments } from './attachments';
import { crewSubtitle } from './chat-list';
import { ChatFace } from './face';
import { ChatContext, ReplyChip, TimelineRow, type ChatContextValue } from './message-items';
import type { MenuAction } from './message-menu-types';
import { buildTimeline, draftItems, type NodeInfo, type TimelineItem } from './timeline';

/** What a new direct chat or crew offers to say first (the web's suggestions). */
const SUGGESTIONS = {
  dm: ['What’s on my plate today?', 'Add a task to review the onboarding flow next Monday', 'Make a page with notes from what I tell you next', 'Fix the failing tests in my repo on my laptop'],
  crew: ['Plan the login page and hand out the work', '@tester check the signup flow and file bugs', '@docs update the README for the new release'],
} as const;

/**
 * A card waiting for you that the phone does not answer in place (the card's
 * own buttons do that: `chatApprovalAnswers`). Needs me lists only what a
 * node's runs ask for their agents; the rest (a secret, a sign-in, a computer
 * request) opens in the Node chat on the web, at that card.
 */
async function openApproval(client: QueryClient, message: ChatMessage) {
  const cards = await client.fetchQuery({ ...nodeCardsQuery(), staleTime: 30_000 }).catch(() => null);
  if (cards?.approvals.some((card) => card.id === message.id)) {
    router.push('/needs-me');
    return;
  }
  const url = nodeCardUrl({ id: message.id, roomId: message.roomId }, cards?.nodeUrl);
  if (url) void Linking.openURL(url).catch(() => undefined);
  else Alert.alert('Answer it in Ensemble Node', 'Open this chat in Ensemble Node on the web to allow it or not.');
}

/** How far from the newest message the jump-to-latest button shows. */
const JUMP_AFTER = 320;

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
  const pins = usePins(roomId);
  const send = useSendMessage(roomId);
  const markRead = useMarkRead(roomId);
  const react = useReact(roomId);
  const pin = usePin(roomId);
  const remove = useDeleteMessage(roomId);
  const attachments = useAttachments();
  const sheet = useActionSheet();
  const showSheet = sheet.show;
  // `mutate` keeps its identity; the mutation objects do not, so the chat context depends on these.
  const sendMessage = send.mutate;
  const reactTo = react.mutate;
  const setPin = pin.mutate;
  const deleteMessage = remove.mutate;
  const readUpTo = markRead.mutate;

  const list = messages.data?.messages;
  // The messages laid out. Replies still streaming are added by the list itself, so a new word re-renders only that.
  const messageItems = useMemo(() => buildTimeline(list ?? [], [], nodes, meId), [list, nodes, meId]);

  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const headerHeight = useHeaderHeight();
  const bottom = Math.max(insets.bottom, space.md);
  const listRef = useRef<FlashListRef<TimelineItem>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<(ReplyTo & { who: string }) | null>(null);

  // Read up to the newest message whenever one arrives while the chat is open.
  const newest = useMemo(() => [...(list ?? [])].reverse().find((row) => !row.local)?.seq ?? 0, [list]);
  const readTo = useRef(0);
  useEffect(() => {
    if (!newest || newest <= readTo.current) return;
    readTo.current = newest;
    readUpTo(newest);
  }, [newest, readUpTo]);

  // Opened from Search at a message: the list starts there instead of at the newest message.
  // FlashList reads this on mount only, so later changes to the list do not move you.
  const focusIndex = useMemo(() => (focus ? messageItems.findIndex((item) => 'message' in item && item.message.id === focus) : -1), [focus, messageItems]);

  const takeReady = attachments.takeReady;
  const readyCount = attachments.ready.length;
  const submit = useCallback(
    (body: string) => {
      if (!body && !readyCount) return;
      sendMessage({ meId, body, clientId: newClientId(), replyTo: replyTo ? { id: replyTo.id, handle: replyTo.handle, excerpt: replyTo.excerpt, authorKind: replyTo.authorKind } : null, files: takeReady() });
      // The composer leaves controlled text to the screen. A failed send keeps its words in the list, with Retry.
      setText('');
      setReplyTo(null);
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    },
    [meId, readyCount, replyTo, sendMessage, takeReady, setReplyTo, setText],
  );

  // Files open as in the Files screen: Quick Look, Save to Files, Share; Markdown and code in the view-only sheet.
  const { open: openRecord } = useOpenFile();
  const openFile = useCallback((file: MessageFile) => openRecord(fileRecordFrom(file)), [openRecord]);

  const menuFor = useCallback(
    (message: ChatMessage) => {
      const deleted = isDeleted(message);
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
            if (process.env.EXPO_OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          },
        });
      }
      // Only messages everyone here can read can be pinned.
      if (!message.private) {
        actions.push({
          key: pinned ? 'unpin' : 'pin',
          label: pinned ? 'Unpin' : 'Pin',
          icon: 'pin',
          onPress: () =>
            setPin(
              { messageId: message.id, pinned: !pinned },
              { onError: (error) => Alert.alert("Couldn't pin that", error instanceof Error ? error.message : 'Try again.') },
            ),
        });
      }
      // A turn's trace is for the owner of the node that wrote it.
      if (message.authorKind === 'node' && message.authorNodeId && myNodes.has(message.authorNodeId) && turnId) {
        actions.push({
          key: 'trace',
          label: 'Trace',
          icon: 'trace',
          onPress: () => {
            fetchTurnTrace(turnId).then(
              (view) => Alert.alert('Trace', traceSummary(view)),
              (error: unknown) => Alert.alert("Couldn't load the trace", error instanceof Error ? error.message : 'Try again.'),
            );
          },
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
              { text: 'Delete', style: 'destructive', onPress: () => deleteMessage(message, { onError: (error) => Alert.alert("Couldn't delete it", error instanceof Error ? error.message : 'Try again.') }) },
            ]),
        });
      }
      const reacted = new Set(reactionsOf(message).flatMap((row) => (row.accounts.includes(meId) ? [row.emoji] : [])));
      return { actions, reactions: reactionSet.map((emoji) => ({ emoji, mine: reacted.has(emoji) })), disabled: Boolean(message.local) || deleted };
    },
    [deleteMessage, meId, myNodes, nodes, reactionSet, room?.pinned, setPin],
  );

  const context: ChatContextValue = useMemo(
    () => ({
      meId,
      nodesByHandle,
      menuFor,
      onReact: (message, emoji) => reactTo({ message, emoji, meId }, { onError: (error) => Alert.alert("Couldn't react", error instanceof Error ? error.message : 'Try again.') }),
      onOpenFile: (_message, file) => openFile(file),
      onOpenImages: (_message, files) => {
        if (files.length === 1) openFile(files[0]!);
        else showSheet({ title: `${files.length} images`, options: files.map((file) => ({ label: file.name, onPress: () => openFile(file) })) });
      },
      onRetry: (message) => {
        const input = retryInput(message);
        if (input) sendMessage({ ...input, meId });
      },
      onLink: (href) => void Linking.openURL(href).catch(() => undefined),
      onOpenApproval: (message) => void openApproval(client, message),
    }),
    [client, meId, menuFor, nodesByHandle, openFile, reactTo, sendMessage, showSheet],
  );

  function openProfile() {
    if (!room) return;
    if (room.kind === 'crew') router.push({ pathname: '/node/crew/[roomId]', params: { roomId: room.id } });
    else if (dmNode) router.push({ pathname: '/node/node-profile/[nodeId]', params: { nodeId: dmNode.id } });
  }

  function openMore() {
    const pinned = pins.data ?? [];
    showSheet({
      title: room?.title ?? undefined,
      options: [
        { label: room?.kind === 'crew' ? 'Crew profile' : 'Node profile', onPress: openProfile },
        ...(pinned.length
          ? [
              {
                label: `Pinned messages (${pinned.length})`,
                onPress: () =>
                  showSheet({
                    title: 'Pinned',
                    options: pinned.slice(0, 8).map((row) => ({
                      label: messagePreview(row).slice(0, 60) || 'Message',
                      onPress: () => {
                        const index = messageItems.findIndex((item) => 'message' in item && item.message.id === row.id);
                        if (index >= 0) listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.3 });
                        else Alert.alert('Pinned message', messagePreview(row));
                      },
                    })),
                  }),
              },
            ]
          : []),
      ],
    });
  }

  const crew = room?.kind === 'crew';
  const header = room ? (
    <HeaderCapsule
      title={crew ? (room.title ?? 'Crew') : (dmNode?.name ?? room.title ?? 'Chat')}
      subtitle={crew ? crewSubtitle(room) : dmNode ? `@${dmNode.handle} · ${dmRole ?? 'node'}` : ' '}
      leading={
        crew ? (
          <MemberCluster members={[...nodes.values()].map((node) => ({ id: node.id, appearance: node.face, name: node.name }))} size={40} faceSize={24} />
        ) : (
          <ChatFace appearance={dmNode?.face} size={34} />
        )
      }
      onPress={openProfile}
      accessibilityHint={crew ? 'Opens the crew profile' : 'Opens the node profile'}
    />
  ) : null;

  const placeholder = crew ? 'Message your crew' : `Message ${dmNode?.name ?? room?.title ?? ''}`.trim();
  // A failed refetch keeps what was loaded on screen; only a first load that failed shows the error.
  const failed = (boot.isError && !boot.data) || (messages.isError && !messages.data);

  return (
    <ChatContext.Provider value={context}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Stack.Screen options={{ headerTitle: () => header, headerRight: () => <GlassButton icon="more" label="More" onPress={openMore} /> }} />
        <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={space.sm - bottom} style={{ flex: 1 }}>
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
                focusIndex={focusIndex}
                loadingOlder={messages.loadingOlder}
                onLoadOlder={messages.loadOlder}
                empty={<EmptyChat room={room} node={dmNode} role={dmRole} top={headerHeight} disabled={!verified} onPick={submit} />}
              />
            )}
          </View>
          <View style={{ paddingHorizontal: 14, paddingTop: 6, paddingBottom: bottom }}>
            {!verified ? (
              <AppText variant="caption" style={{ textAlign: 'center', marginBottom: 8 }}>
                Verify your email in Ensemble to talk to nodes.
              </AppText>
            ) : null}
            {replyTo ? <ReplyChip title={`Replying to ${replyTo.who}`} excerpt={replyTo.excerpt} onClose={() => setReplyTo(null)} /> : null}
            {attachments.items.length ? <AttachmentRow items={attachments.items} onRemove={attachments.remove} onRetry={attachments.retry} /> : null}
            <ChatComposer
              roomId={roomId}
              placeholder={placeholder}
              text={text}
              onChangeText={setText}
              onSend={submit}
              canSendEmpty={readyCount > 0}
              sendDisabled={attachments.uploading || !verified}
              inputRef={inputRef}
              onAttach={() => {
                if (attachments.full) {
                  Alert.alert('Eight files at most', 'A message can carry up to eight files.');
                  return;
                }
                showSheet({
                  options: [
                    { label: 'Photo library', onPress: () => void attachments.pickPhotos() },
                    { label: 'Choose a file', onPress: () => void attachments.pickFiles() },
                  ],
                });
              }}
            />
          </View>
        </KeyboardAvoidingView>
        {sheet.element}
      </View>
    </ChatContext.Provider>
  );
}

/**
 * The conversation: the laid-out messages, then the replies still being
 * written. It reads the drafts itself, so a streaming word re-renders only
 * this list's draft row, and keeps you on the newest words unless you
 * scrolled up.
 */
function ChatList({
  roomId,
  messageItems,
  nodes,
  listRef,
  top,
  focusIndex,
  loadingOlder,
  onLoadOlder,
  empty,
}: {
  roomId: string;
  messageItems: TimelineItem[];
  nodes: ReadonlyMap<string, NodeInfo>;
  listRef: RefObject<FlashListRef<TimelineItem> | null>;
  top: number;
  focusIndex: number;
  loadingOlder: boolean;
  onLoadOlder: () => Promise<void>;
  empty: ReactNode;
}) {
  const drafts = useRoomDrafts(roomId);
  const items = useMemo(() => [...messageItems, ...draftItems(drafts, nodes)], [messageItems, drafts, nodes]);
  const [showJump, setShowJump] = useState(false);
  const nearBottom = useRef(true);

  const streamed = drafts.reduce((total, draft) => total + draft.text.length + draft.tools.length, 0);
  useEffect(() => {
    if (streamed && nearBottom.current) listRef.current?.scrollToEnd({ animated: false });
  }, [streamed, listRef]);

  if (!items.length) return <>{empty}</>;

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const fromBottom = contentSize.height - layoutMeasurement.height - contentOffset.y;
    nearBottom.current = fromBottom < 120;
    const show = fromBottom > JUMP_AFTER;
    if (show !== showJump) setShowJump(show);
  }

  return (
    <>
      <FlashList
        ref={listRef}
        data={items}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.type}
        renderItem={({ item }) => <TimelineRow item={item} />}
        maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: 0.25 }}
        initialScrollIndex={focusIndex >= 0 ? focusIndex : undefined}
        initialScrollIndexParams={{ viewOffset: -(top + 12) }}
        // Tall replies settle their height after the first layout: land on the newest message once they have.
        onLoad={() => {
          if (focusIndex >= 0) return;
          setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 60);
        }}
        onStartReached={() => void onLoadOlder()}
        onStartReachedThreshold={0.5}
        onScroll={onScroll}
        scrollEventThrottle={64}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingTop: top + 6, paddingBottom: space.lg, paddingHorizontal: space.lg }}
        ListHeaderComponent={loadingOlder ? <ActivityIndicator color={colors.mu} style={{ paddingVertical: space.md }} /> : null}
      />
      {showJump ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Jump to the latest message"
          hitSlop={4}
          onPress={() => listRef.current?.scrollToEnd({ animated: true })}
          style={{ position: 'absolute', bottom: 6, alignSelf: 'center', width: size.iconButton, height: size.iconButton, alignItems: 'center', justifyContent: 'center' }}>
          <GlassSurface fill="glass" interactive style={{ width: 38, height: 38, borderRadius: radius.capsule, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="scrollDown" size={18} />
          </GlassSurface>
        </Pressable>
      ) : null}
    </>
  );
}

/** The composer, with the orange Stop while a reply is being written here. It reads the drafts itself. */
function ChatComposer({
  roomId,
  placeholder,
  text,
  onChangeText,
  onSend,
  canSendEmpty,
  sendDisabled,
  inputRef,
  onAttach,
}: {
  roomId: string;
  placeholder: string;
  text: string;
  onChangeText: (text: string) => void;
  onSend: (text: string) => void;
  canSendEmpty: boolean;
  sendDisabled: boolean;
  inputRef: RefObject<ComponentRef<typeof TextInput> | null>;
  onAttach: () => void;
}) {
  const drafts = useRoomDrafts(roomId);
  const stop = useStopRoom(roomId);
  const running = drafts.some((draft) => draft.endedAt === undefined);
  return (
    <Composer
      placeholder={placeholder}
      value={text}
      onChangeText={onChangeText}
      onSend={onSend}
      canSendEmpty={canSendEmpty}
      sendDisabled={sendDisabled}
      running={running}
      sendWhileRunning
      onStop={() => stop.mutate(undefined, { onError: (error) => Alert.alert("Couldn't stop", error instanceof Error ? error.message : 'Try again.') })}
      onAttach={onAttach}
      showMic
      idleIcon="send"
      inputRef={inputRef}
    />
  );
}

function EmptyChat({ room, node, role, top, disabled, onPick }: { room: NodeRoom; node: NodeInfo | undefined; role: string | null; top: number; disabled: boolean; onPick: (text: string) => void }) {
  const crew = room.kind === 'crew';
  const suggestions = crew ? SUGGESTIONS.crew : SUGGESTIONS.dm;
  return (
    <View style={{ flex: 1, paddingTop: top + 64, alignItems: 'center', paddingHorizontal: space.xxl }}>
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
        {suggestions.map((suggestion) => (
          <Pressable
            key={suggestion}
            accessibilityRole="button"
            accessibilityHint="Sends this message"
            disabled={disabled}
            onPress={() => onPick(suggestion)}
            style={({ pressed }) => ({
              maxWidth: 320,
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
        ))}
      </View>
    </View>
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
