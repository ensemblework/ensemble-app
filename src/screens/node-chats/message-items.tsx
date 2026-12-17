import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Pressable, View } from 'react-native';
import Reanimated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';

import { useReadsNext } from '@/api/node/messages';
import type { NodeLiveMessage } from '@/api/node/frames';
import { authHeaders, originalUrl } from '@/api/node/messages-files';
import { fileMeta, isDeleted, isImage, messageFiles, messagePreview, reactionsOf, replyOf, type ChatMessage, type MessageFile, type MessageTool } from '@/api/node/messages-schema';
import { config } from '@/api/config';
import { AppText } from '@/components/app-text';
import { DatePill } from '@/components/date-pill';
import { FileChangesCard } from '@/components/file-changes-card';
import { FileChip } from '@/components/file-chip';
import { Icon } from '@/components/icon';
import { ImageGrid } from '@/components/image-stack';
import { MarkdownView, type RenderLink } from '@/components/markdown-view';
import { colors, radius, space } from '@/theme';
import { tintWash } from '@/theme/tokens';
import { haptics } from '@/utils/haptics';

import { ApprovalCard } from './approval-card';
import { useChat } from './chat-context';
import { ChatFace } from './face';
import { MentionChip } from './mention-chip';
import { MessageMenu } from './message-menu';
import { clockTime, hasLinks, type ApprovalCardItem, type NodeInfo, type TimelineItem } from './timeline';
import { stepsWords } from './trace';

/**
 * One list item of the conversation (DESIGN_SPEC §4). A row is drawn again
 * only when what it shows changed: the list rebuilds its items whenever a
 * message arrives, but a message that did not change keeps the same object
 * (React Query's structural sharing), so most rows are skipped.
 */
export const TimelineRow = memo(function TimelineRow({ item }: { item: TimelineItem }) {
  switch (item.type) {
    case 'day':
      return (
        <View style={{ paddingTop: 10, paddingBottom: 6 }}>
          <DatePill label={item.label} />
        </View>
      );
    case 'own':
      return <OwnMessage message={item.message} showTime={item.showTime} joined={item.joined ?? false} />;
    case 'node':
      return <NodeMessage message={item.message} node={item.node} showHeader={item.showHeader} tail={item.tail} tools={item.tools} cards={item.cards} wide={item.wide ?? false} />;
    case 'approval':
      return (
        <View style={{ paddingTop: 12 }}>
          <ApprovalCard card={{ message: item.message, state: item.state }} node={item.node} />
        </View>
      );
    case 'files':
      return (
        <View style={{ paddingTop: 12 }}>
          <FileChangesCard message={item.message} />
        </View>
      );
    case 'failed':
      return <FailedTurn message={item.message} node={item.node} retry={item.retry} />;
    case 'system':
      return (
        <AppText variant="caption" style={{ textAlign: 'center', marginHorizontal: space.lg, marginTop: 14, marginBottom: 2, color: colors.mu2, fontSize: 12 }}>
          {item.message.body}
        </AppText>
      );
    case 'draft':
      return <DraftMessage draft={item.draft} node={item.node} waiting={item.waiting} />;
    case 'activity':
      return <ActivityLine node={item.node} text={item.text} since={item.since} waiting={item.waiting} cardId={item.cardId} reconnecting={item.reconnecting ?? false} />;
  }
}, sameRow);

/** Whether two items draw the same row. */
export function sameRow(a: { item: TimelineItem }, b: { item: TimelineItem }): boolean {
  const x = a.item;
  const y = b.item;
  if (x === y) return true;
  if (x.type !== y.type || x.key !== y.key) return false;
  switch (x.type) {
    case 'day':
      return x.label === (y as typeof x).label;
    case 'own': {
      const other = y as typeof x;
      return x.message === other.message && x.showTime === other.showTime && x.joined === other.joined;
    }
    case 'node': {
      const other = y as typeof x;
      return (
        x.message === other.message &&
        x.node === other.node &&
        x.showHeader === other.showHeader &&
        x.tail === other.tail &&
        x.wide === other.wide &&
        x.cards.length === other.cards.length &&
        x.cards.every((card, index) => card.message === other.cards[index]!.message && card.state === other.cards[index]!.state)
      );
    }
    case 'approval': {
      const other = y as typeof x;
      return x.message === other.message && x.node === other.node && x.state === other.state;
    }
    case 'files':
    case 'system':
      return x.message === (y as typeof x).message;
    case 'failed': {
      const other = y as typeof x;
      return x.message === other.message && x.node === other.node && x.retry === other.retry;
    }
    case 'draft': {
      const other = y as typeof x;
      return x.draft === other.draft && x.node === other.node && x.waiting === other.waiting;
    }
    case 'activity': {
      const other = y as typeof x;
      return x.node === other.node && x.text === other.text && x.since === other.since && x.waiting === other.waiting && x.cardId === other.cardId && x.reconnecting === other.reconnecting;
    }
  }
}

// ── Shapes ───────────────────────────────────────────────────────────────────

/** Message text: 15 / 22 on both surfaces (DESIGN_SPEC §2.2). */
const MESSAGE_TEXT = { fontSize: 15, lineHeight: 22 } as const;

/** A bubble's corners: 18, and 6 where the next bubble of the same run joins it. */
function corners(side: 'left' | 'right', joined: boolean) {
  return {
    borderRadius: radius.lg,
    borderCurve: 'continuous' as const,
    ...(joined ? (side === 'right' ? { borderBottomRightRadius: radius.xs } : { borderBottomLeftRadius: radius.xs }) : {}),
  };
}

// ── Your messages ────────────────────────────────────────────────────────────

function OwnMessage({ message, showTime, joined }: { message: ChatMessage; showTime: boolean; joined: boolean }) {
  const chat = useChat();
  const deleted = isDeleted(message);
  const reply = replyOf(message);
  const files = messageFiles(message);
  const images = files.filter(isImage);
  const others = files.filter((file) => !isImage(file));
  const failed = Boolean(message.failed);
  return (
    <View style={{ alignItems: 'flex-end', marginTop: 6, gap: 6 }}>
      {images.length && !deleted ? <MessageImages message={message} images={images} align="right" /> : null}
      {deleted ? (
        <DeletedLine />
      ) : message.body || reply ? (
        <MessageMenu items={() => chat.menuFor(message)} disabled={Boolean(message.local)} onReact={(emoji) => chat.onReact(message, emoji)} preview={{ text: message.body, mine: true }} align="right">
          <View
            style={{
              alignSelf: 'flex-end',
              maxWidth: '86%',
              flexShrink: 1,
              overflow: 'hidden',
              backgroundColor: tintWash(chat.tint),
              ...corners('right', joined),
              paddingHorizontal: 14,
              paddingVertical: 8,
              gap: 6,
              opacity: failed ? 0.6 : 1,
            }}>
            {reply ? <QuoteInBubble reply={reply} /> : null}
            {message.body ? (
              <AppText variant="ownBubble" style={[MESSAGE_TEXT, { color: colors.tx }]}>
                {message.body}
              </AppText>
            ) : null}
          </View>
        </MessageMenu>
      ) : null}
      {others.length && !deleted ? <MessageFileChips message={message} files={others} align="right" /> : null}
      <Reactions message={message} align="right" />
      {failed ? <NotSent message={message} /> : showTime ? <SentLine message={message} /> : null}
      {message.clientId ? <ReadsNextLine clientId={message.clientId} /> : null}
    </View>
  );
}

/**
 * Under your last bubble: its time, or "Sending…" once the server has not said it arrived for 600 ms (DESIGN_SPEC
 * §4.2). The line's room is kept from the start, so nothing moves when the words appear.
 */
function SentLine({ message }: { message: ChatMessage }) {
  const sending = Boolean(message.sending);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!sending) return;
    const timer = setTimeout(() => setSlow(true), 600);
    return () => clearTimeout(timer);
  }, [sending]);
  const hidden = sending && !slow;
  return (
    <AppText variant="time" style={hidden ? { opacity: 0 } : null} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}>
      {sending ? 'Sending…' : clockTime(message.createdAt)}
    </AppText>
  );
}

/** A message that did not go: why, Retry and Edit (DESIGN_SPEC §4.2). */
function NotSent({ message }: { message: ChatMessage }) {
  const chat = useChat();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      <Icon name="error" size={13} color={colors.red} />
      <AppText variant="caption" style={{ color: colors.red, fontSize: 12, flexShrink: 1 }} accessibilityLiveRegion="polite">
        {message.failed && message.failed !== 'Not sent. Check the connection.' ? `Not sent: ${message.failed.replace(/\.$/, '')}` : 'Not sent'}
      </AppText>
      <TextButton icon="retry" label="Retry" onPress={() => chat.onRetry(message)} tone={colors.red} />
      {message.body ? <TextButton label="Edit" onPress={() => chat.onEdit(message)} tone={colors.red} /> : null}
    </View>
  );
}

/** "{Name} reads this next": sent while the node worked, until it posts or starts its next turn (DESIGN_SPEC §4.5). */
function ReadsNextLine({ clientId }: { clientId: string }) {
  const chat = useChat();
  const readsNext = useReadsNext(chat.roomId);
  const row = readsNext[clientId];
  if (!row) return null;
  const name = chat.nodes.get(row.nodeId)?.name ?? 'It';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Icon name="clock" size={12} color={colors.mu2} />
      <AppText variant="time">{`${name} reads this next`}</AppText>
    </View>
  );
}

function TextButton({ label, icon, onPress, tone = colors.mu }: { label: string; icon?: 'retry'; onPress: () => void; tone?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={10}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28, paddingHorizontal: 4, opacity: pressed ? 0.6 : 1 })}>
      {icon ? <Icon name={icon} size={12} color={tone} /> : null}
      <AppText variant="caption" style={{ color: tone, fontSize: 12, fontWeight: '600' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function QuoteInBubble({ reply }: { reply: NonNullable<ReturnType<typeof replyOf>> }) {
  const who = reply.authorKind === 'node' && reply.handle ? `@${reply.handle}` : reply.handle ? reply.handle : 'You';
  return (
    <View style={{ borderLeftWidth: 2, borderLeftColor: colors.glassLine, paddingLeft: 8, gap: 1 }}>
      <AppText variant="quoteLabel">{who}</AppText>
      <AppText variant="caption" numberOfLines={2} style={{ color: colors.tx2 }}>
        {reply.excerpt}
      </AppText>
    </View>
  );
}

function DeletedLine() {
  return (
    <View style={{ borderRadius: radius.lg, borderCurve: 'continuous', borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 8 }}>
      <AppText variant="callout" style={{ color: colors.mu, fontStyle: 'italic' }}>
        Message deleted
      </AppText>
    </View>
  );
}

// ── Node replies ─────────────────────────────────────────────────────────────

/** `@handle` of a node in this room becomes a link the renderer draws as a chip. */
export function withMentions(text: string, handles: ReadonlyMap<string, unknown>): string {
  if (!handles.size) return text;
  return text.replace(/(^|[\s(])@([a-z0-9][\w-]*)/gi, (whole, before: string, handle: string) => (handles.has(handle.toLowerCase()) ? `${before}[@${handle}](mention:${handle.toLowerCase()})` : whole));
}

function useRenderLink(): RenderLink {
  const chat = useChat();
  return function renderLink({ href, label, key }) {
    if (href.startsWith('mention:')) {
      const node = chat.nodesByHandle.get(href.slice('mention:'.length));
      return <MentionChip key={key} handle={node?.handle ?? label.replace(/^@/, '')} face={node?.face} />;
    }
    // Issue and pull request numbers read as underlined text, as in the crew mockup.
    if (/^#\d+$/.test(label)) {
      return (
        <AppText key={key} accessibilityRole="link" onPress={() => chat.onLink(href)} style={{ textDecorationLine: 'underline', color: colors.tx }}>
          {label}
        </AppText>
      );
    }
    return undefined;
  };
}

/** In a crew, the first bubble of a run: the node's face (16), its name in its colour, the time (DESIGN_SPEC §4.1). */
function NameLine({ node, time }: { node: NodeInfo | null; time: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14, marginBottom: 4, marginRight: space.xl }}>
      <ChatFace appearance={node?.face} size={16} />
      <AppText variant="nodeName" numberOfLines={1} style={{ flexShrink: 1, fontSize: 12.5, fontWeight: '600', color: node?.face.color ?? colors.tx2 }}>
        {node?.name ?? 'Someone'}
      </AppText>
      <AppText variant="time" style={{ flexShrink: 0 }}>
        {time}
      </AppText>
    </View>
  );
}

/** Plain paragraphs only: the bubble can fit its words. Blocks (lists, quotes, code) and links (a record's card) take the width. */
function fitsWords(body: string): boolean {
  return !/^\s*(?:[-*+]\s|\d+[.)]\s|>|#|```|\|)/m.test(body) && !/\]\(|https?:\/\//.test(body);
}

function NodeMessage({
  message,
  node,
  showHeader,
  tail,
  tools,
  cards,
  wide,
}: {
  message: ChatMessage;
  node: NodeInfo | null;
  showHeader: boolean;
  tail: boolean;
  tools: MessageTool[];
  cards: ApprovalCardItem[];
  wide: boolean;
}) {
  const chat = useChat();
  const renderLink = useRenderLink();
  const deleted = isDeleted(message);
  const files = deleted ? [] : messageFiles(message);
  const images = files.filter(isImage);
  const others = files.filter((file) => !isImage(file));
  const reply = replyOf(message);
  const source = withMentions(message.body, chat.nodesByHandle);
  const fit = !wide && !reply && !others.length && fitsWords(message.body);
  return (
    <View style={{ marginTop: showHeader ? (chat.crew ? 0 : 14) : 2 }}>
      {showHeader && chat.crew ? <NameLine node={node} time={clockTime(message.createdAt)} /> : null}
      {cards.map((card) => (
        <View key={card.message.id} style={{ marginBottom: 8 }}>
          <ApprovalCard card={card} node={node} />
        </View>
      ))}
      {tools.length ? <StepsRow tools={tools} onPress={() => chat.onOpenTrace(message, tools, false)} /> : null}
      {deleted ? (
        <View style={{ alignSelf: 'flex-start' }}>
          <DeletedLine />
        </View>
      ) : source || reply || others.length ? (
        <MessageMenu
          items={() => chat.menuFor(message)}
          disabled={Boolean(message.local)}
          onReact={(emoji) => chat.onReact(message, emoji)}
          preview={{ text: messagePreview(message), mine: false }}
          align="left"
          interactive={others.length > 0 || hasLinks(message.body)}>
          <View style={[nodeBubble, fit ? { alignSelf: 'flex-start', maxWidth: '86%' } : null, corners('left', !tail), { gap: 8 }]}>
            {reply ? <QuoteInBubble reply={reply} /> : null}
            {source ? <MarkdownView source={source} variant="chat" gap={8} onLink={chat.onLink} renderLink={renderLink} /> : null}
            {others.length ? <MessageFileChips message={message} files={others} align="left" /> : null}
          </View>
        </MessageMenu>
      ) : null}
      {images.length ? (
        <View style={{ marginTop: 6 }}>
          <MessageImages message={message} images={images} align="left" />
        </View>
      ) : null}
      <Reactions message={message} align="left" />
      {tail && !chat.crew ? (
        <AppText variant="time" style={{ marginTop: 4, marginLeft: 2 }}>
          {clockTime(message.createdAt)}
        </AppText>
      ) : null}
    </View>
  );
}

/** A node's bubble: grey on the canvas, the whole row unless its words fit (`fitsWords`), clipped to it. */
const nodeBubble = {
  alignSelf: 'stretch',
  minWidth: 0,
  overflow: 'hidden',
  backgroundColor: colors.bubbleNode,
  paddingHorizontal: 14,
  paddingVertical: 8,
} as const;

/**
 * The steps a reply took, folded into one quiet row above it: "6 steps", "· 1 failed" in red, a chevron
 * (DESIGN_SPEC §4.4). It opens the steps in the trace sheet.
 */
function StepsRow({ tools, onPress, live = false }: { tools: readonly MessageTool[]; onPress: () => void; live?: boolean }) {
  const words = useMemo(() => stepsWords(tools, live), [tools, live]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[words.text, words.failed ? `${words.failed} failed` : null].filter(Boolean).join(', ')}
      accessibilityHint="Shows each step"
      hitSlop={6}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => ({
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 30,
        marginBottom: 4,
        marginLeft: -6,
        paddingHorizontal: 6,
        borderRadius: radius.xs,
        backgroundColor: pressed ? colors.s2 : 'transparent',
      })}>
      {/* While the reply is being written its steps tick by under a small spinner. */}
      {live ? (
        <Reanimated.View entering={FadeIn.duration(180)}>
          <ActivityIndicator size="small" color={colors.mu} style={{ transform: [{ scale: 0.75 }] }} />
        </Reanimated.View>
      ) : null}
      <AppText variant="caption" style={{ fontSize: 13, color: live ? colors.tx2 : colors.mu }} numberOfLines={1}>
        {words.text}
      </AppText>
      {words.failed ? (
        <AppText variant="caption" style={{ fontSize: 13, color: colors.red }}>
          {`· ${words.failed} failed`}
        </AppText>
      ) : null}
      <Icon name="chevronRight" size={14} color={colors.mu} />
    </Pressable>
  );
}

// ── A turn that failed ───────────────────────────────────────────────────────

/** A node's turn ended in an error: one plain sentence and Retry, inline, never a banner (DESIGN_SPEC §4.2). */
function FailedTurn({ message, node, retry }: { message: ChatMessage; node: NodeInfo | null; retry: ChatMessage | null }) {
  const chat = useChat();
  return (
    <View style={{ marginTop: 12, alignItems: 'flex-start', gap: 8 }}>
      <View
        accessible
        accessibilityLabel={`${node?.name ?? 'The node'} couldn't finish. ${message.body}`}
        style={{ flexDirection: 'row', gap: 8, alignSelf: 'stretch', paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.sm, borderCurve: 'continuous', backgroundColor: tintWash(colors.red, 0.08) }}>
        <View style={{ paddingTop: 2 }}>
          <Icon name="error" size={15} color={colors.red} />
        </View>
        <AppText variant="callout" style={{ flex: 1, fontSize: 13.5, lineHeight: 20, color: colors.tx2 }}>
          {message.body || `${node?.name ?? 'The node'} couldn't finish.`}
        </AppText>
      </View>
      {retry ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry"
          accessibilityHint="Sends the message it was answering again"
          onPress={() => {
            haptics.tap();
            chat.onSendAgain(retry);
          }}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: radius.capsule, backgroundColor: pressed ? colors.s3 : colors.s2 })}>
          <Icon name="retry" size={14} color={colors.tx} />
          <AppText variant="chipTitle" style={{ fontWeight: '500', fontSize: 13 }}>
            Retry
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

// ── Files, images, reactions ─────────────────────────────────────────────────

function MessageFileChips({ message, files, align }: { message: ChatMessage; files: MessageFile[]; align: 'left' | 'right' }) {
  const chat = useChat();
  // Only the sender (I, or my node) can open a file; others see its name.
  const openable = message.authorAccountId === chat.meId;
  return (
    <View style={{ gap: 6, alignItems: align === 'right' ? 'flex-end' : 'flex-start' }}>
      {files.map((file) => (
        <FileChip key={file.id} variant="pill" name={file.name} meta={fileMeta(file)} onPress={openable ? () => chat.onOpenFile(message, file) : undefined} />
      ))}
    </View>
  );
}

function MessageImages({ message, images, align }: { message: ChatMessage; images: MessageFile[]; align: 'left' | 'right' }) {
  const chat = useChat();
  const openable = message.authorAccountId === chat.meId;
  return (
    <ImageGrid
      align={align}
      images={images.map((file) => ({ key: file.id, name: file.name, source: openable && !config.useMocks && !message.local ? { uri: originalUrl(file.id), headers: authHeaders() } : null }))}
      onPress={openable ? () => chat.onOpenImages(message, images) : undefined}
    />
  );
}

function Reactions({ message, align }: { message: ChatMessage; align: 'left' | 'right' }) {
  const chat = useChat();
  const list = reactionsOf(message);
  if (!list.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4, justifyContent: align === 'right' ? 'flex-end' : 'flex-start' }}>
      {list.map((reaction) => {
        const mine = reaction.accounts.includes(chat.meId);
        return (
          <Pressable
            key={reaction.emoji}
            accessibilityRole="button"
            accessibilityState={{ selected: mine }}
            accessibilityLabel={`${reaction.emoji} ${reaction.count}${mine ? ', yours' : ''}`}
            onPress={() => chat.onReact(message, reaction.emoji)}
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 28, paddingHorizontal: 9, borderRadius: radius.capsule, borderWidth: 1, borderColor: mine ? colors.glassLine : colors.line, backgroundColor: mine ? colors.segmentOn : colors.s1 }}>
            <AppText variant="callout">{reaction.emoji}</AppText>
            <AppText variant="caption" style={{ color: colors.tx2, fontVariant: ['tabular-nums'] }}>
              {reaction.count}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

// ── A reply still being written ──────────────────────────────────────────────

/** A reply streaming in: its steps folded above, its words growing in the bubble, no cursor (DESIGN_SPEC §4.2). */
function DraftMessage({ draft, node, waiting }: { draft: NodeLiveMessage; node: NodeInfo | null; waiting: boolean }) {
  const chat = useChat();
  const renderLink = useRenderLink();
  const tools: MessageTool[] = useMemo(() => draft.tools.map((tool) => ({ id: tool.id, name: tool.name, state: tool.state, summary: tool.summary ?? null })), [draft.tools]);
  const writing = draft.endedAt === undefined && !waiting;
  return (
    <Reanimated.View entering={FadeIn.duration(200)} style={{ marginTop: chat.crew ? 0 : 14 }}>
      {chat.crew ? <NameLine node={node} time="now" /> : null}
      {tools.length ? <StepsRow tools={tools} live={writing} onPress={() => chat.onOpenTrace(null, tools, writing, draft.id)} /> : null}
      {draft.text ? (
        <View style={[nodeBubble, corners('left', false)]}>
          <MarkdownView source={withMentions(draft.text, chat.nodesByHandle)} variant="chat" gap={8} onLink={chat.onLink} renderLink={renderLink} streaming={writing} />
        </View>
      ) : null}
    </Reanimated.View>
  );
}

// ── What a node at work is doing ─────────────────────────────────────────────

/**
 * The activity line (DESIGN_SPEC §4.3): the node's face working, what it does in a few words with a soft pulse,
 * and after 10 s the time it has worked. Waiting on a card, it is amber and still, and takes you to the question.
 */
function ActivityLine({ node, text, since, waiting, cardId, reconnecting }: { node: NodeInfo | null; text: string; since: number | null; waiting: boolean; cardId: string | null; reconnecting: boolean }) {
  const chat = useChat();
  const name = node?.name ?? 'The node';
  // The stream is down: whatever it was doing, the line says it is reconnecting, without the amber.
  const amber = waiting && !reconnecting;
  const body = (
    <>
      <ChatFace appearance={node?.face} size={28} state={waiting ? 'idle' : 'working'} animated={!waiting} />
      {chat.crew ? (
        <AppText variant="nodeName" numberOfLines={1} style={{ fontSize: 12.5, fontWeight: '600', color: node?.face.color ?? colors.tx2, flexShrink: 0, maxWidth: '40%' }}>
          {name}
        </AppText>
      ) : null}
      {amber ? (
        <>
          <View style={{ width: 7, height: 7, borderRadius: radius.capsule, backgroundColor: colors.amber }} />
          <AppText variant="caption" style={{ fontSize: 13, color: colors.amber, fontWeight: '500', flexShrink: 1 }} numberOfLines={1}>
            {text}
          </AppText>
          {cardId ? (
            <AppText variant="caption" style={{ fontSize: 13, color: colors.mu, textDecorationLine: 'underline', flexShrink: 0 }}>
              Go to the question
            </AppText>
          ) : null}
        </>
      ) : (
        <>
          <Pulse text={text} />
          {since !== null && !reconnecting ? <Elapsed since={since} /> : null}
        </>
      )}
    </>
  );
  // A status capsule, as a live agent's line in Claude Duet: it fades up when the node starts and grows with its words.
  const style = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    alignSelf: 'flex-start' as const,
    maxWidth: '100%' as const,
    gap: 8,
    minHeight: 36,
    paddingLeft: 4,
    paddingRight: 14,
    borderRadius: radius.capsule,
    borderCurve: 'continuous' as const,
    borderWidth: 1,
    borderColor: amber ? colors.amberLine : colors.line,
    backgroundColor: amber ? colors.amberGlow : colors.s1,
  };
  return (
    <Reanimated.View entering={FadeInDown.duration(260)} layout={LinearTransition.duration(200)} style={{ marginTop: 12, alignItems: 'flex-start' }}>
      {amber && cardId ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name} is waiting for your answer`}
          accessibilityHint="Shows the question"
          onPress={() => {
            haptics.tap();
            chat.onShowMessage(cardId);
          }}
          style={({ pressed }) => [style, { backgroundColor: pressed ? colors.s2 : style.backgroundColor, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
          {body}
        </Pressable>
      ) : (
        <View style={style} accessible accessibilityRole="text" accessibilityLiveRegion="polite" accessibilityLabel={amber ? `${name} is waiting for your answer` : `${name}: ${text}`}>
          {body}
        </View>
      )}
    </Reanimated.View>
  );
}

/** The status words, breathing (opacity 1 → 0.55 → 1 over 1.6 s); still with Reduce Motion. A new phrase fades in. */
function Pulse({ text }: { text: string }) {
  const [opacity] = useState(() => new Animated.Value(1));
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (!cancelled) setReduce(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.55, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduce]);
  // A phrase holds at least 1.5 s, so a quick tool does not flicker past.
  const shown = useHeldText(text, 1500);
  return (
    <Animated.View style={{ opacity, flexShrink: 1 }}>
      {/* Each new phrase fades up in place of the last one. */}
      <Reanimated.View key={shown} entering={reduce ? undefined : FadeInDown.duration(220)}>
        <AppText variant="caption" style={{ fontSize: 13, color: colors.tx2 }} numberOfLines={1}>
          {shown}
        </AppText>
      </Reanimated.View>
    </Animated.View>
  );
}

/** `text`, each value kept on screen at least `hold` ms. */
function useHeldText(text: string, hold: number): string {
  const [shown, setShown] = useState(text);
  // When the phrase on screen came; 0 until the first one has been shown a moment.
  const since = useRef(0);
  useEffect(() => {
    if (!since.current) since.current = Date.now();
  }, []);
  useEffect(() => {
    if (text === shown) return;
    const wait = Math.max(0, since.current + hold - Date.now());
    const timer = setTimeout(() => {
      since.current = Date.now();
      setShown(text);
    }, wait);
    return () => clearTimeout(timer);
  }, [text, shown, hold]);
  return shown;
}

/** "· 12s", "· 2m 5s": shown once the work has taken 10 s, ticking each second. */
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.floor((now - since) / 1000);
  if (seconds < 10) return null;
  const words = seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  return (
    <AppText variant="time" style={{ fontSize: 12, fontVariant: ['tabular-nums'], flexShrink: 0 }} accessibilityLabel={`for ${words}`}>
      {`· ${words}`}
    </AppText>
  );
}

/**
 * Over the composer while the Node stream has been down for 4 s (Ensemble Node's words and place): replies cannot
 * arrive until it is back. Try now opens it again at once.
 */
export function StreamDownLine({ onRetry }: { onRetry: () => void }) {
  return (
    <View accessibilityRole="text" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32, paddingHorizontal: 6, marginBottom: 4 }}>
      <ActivityIndicator size="small" color={colors.mu} />
      <AppText variant="caption" style={{ flex: 1, fontSize: 12, color: colors.mu }}>
        Connection lost. Reconnecting…
      </AppText>
      <TextButton label="Try now" onPress={onRetry} tone={colors.tx} />
    </View>
  );
}

/** The reply quote inside the composer (Reply in a message's menu). */
export function ReplyChip({ title, excerpt, onClose }: { title: string; excerpt: string; onClose: () => void }): ReactNode {
  return (
    <View
      style={{
        marginHorizontal: 2,
        marginBottom: 4,
        borderRadius: radius.sm,
        borderCurve: 'continuous',
        backgroundColor: colors.s2,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingLeft: 12,
        paddingRight: 4,
        paddingVertical: 6,
      }}>
      <View style={{ width: 2, alignSelf: 'stretch', borderRadius: 1, backgroundColor: colors.glassLine }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="quoteLabel">{title}</AppText>
        <AppText variant="filterLabel" numberOfLines={1} style={{ marginTop: 1, fontWeight: '400' }}>
          {excerpt}
        </AppText>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Stop replying" hitSlop={10} onPress={onClose} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="close" size={16} color={colors.mu} />
      </Pressable>
    </View>
  );
}
