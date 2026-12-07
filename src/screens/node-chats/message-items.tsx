import { memo, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';

import type { NodeLiveMessage } from '@/api/node/frames';
import { authHeaders, originalUrl } from '@/api/node/messages-files';
import { fileMeta, isDeleted, isImage, isPdf, messageFiles, messagePreview, reactionsOf, replyOf, type ChatMessage, type MessageFile, type MessageTool } from '@/api/node/messages-schema';
import { config } from '@/api/config';
import { AppText } from '@/components/app-text';
import { DatePill } from '@/components/date-pill';
import { FileChip } from '@/components/file-chip';
import { Icon } from '@/components/icon';
import { ImageStack } from '@/components/image-stack';
import { MarkdownView, type RenderLink } from '@/components/markdown-view';
import { TraceRow } from '@/components/trace-row';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { ApprovalCard } from './approval-card';
import { useChat } from './chat-context';
import { ChatFace } from './face';
import { MentionChip } from './mention-chip';
import { MessageMenu } from './message-menu';
import { clockTime, hasLinks, WORKING_PHRASE_MS, WORKING_PHRASES, type ApprovalCardItem, type NodeInfo, type TimelineItem } from './timeline';
import { toolsLabel } from './trace';

/**
 * One list item of the conversation. A row is drawn again only when what it
 * shows changed: the list rebuilds its items whenever a message arrives, but
 * a message that did not change keeps the same object (React Query's
 * structural sharing), so most rows are skipped.
 */
export const TimelineRow = memo(function TimelineRow({ item }: { item: TimelineItem }) {
  switch (item.type) {
    case 'day':
      return (
        <View style={{ paddingTop: 6, paddingBottom: 12 }}>
          <DatePill label={item.label} />
        </View>
      );
    case 'own':
      return <OwnMessage message={item.message} showTime={item.showTime} />;
    case 'node':
      return <NodeMessage message={item.message} node={item.node} showHeader={item.showHeader} tail={item.tail} tools={item.tools} cards={item.cards} />;
    case 'approval':
      return (
        <View style={{ paddingVertical: 6 }}>
          <ApprovalCard card={{ message: item.message, state: item.state }} node={item.node} />
        </View>
      );
    case 'system':
      return (
        <AppText variant="meta" style={{ textAlign: 'center', marginHorizontal: space.sm, marginTop: 10, marginBottom: 4, lineHeight: 18 }}>
          {item.message.body}
        </AppText>
      );
    case 'draft':
      return <DraftMessage draft={item.draft} node={item.node} waiting={item.waiting} />;
    case 'working':
      return <WorkingRow node={item.node} />;
    case 'waiting':
      return <WaitingRow node={item.node} cardId={item.cardId} />;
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
      return x.message === other.message && x.showTime === other.showTime;
    }
    case 'node': {
      const other = y as typeof x;
      return (
        x.message === other.message &&
        x.node === other.node &&
        x.showHeader === other.showHeader &&
        x.tail === other.tail &&
        x.cards.length === other.cards.length &&
        x.cards.every((card, index) => card.message === other.cards[index]!.message && card.state === other.cards[index]!.state)
      );
    }
    case 'approval': {
      const other = y as typeof x;
      return x.message === other.message && x.node === other.node && x.state === other.state;
    }
    case 'system':
      return x.message === (y as typeof x).message;
    case 'draft': {
      const other = y as typeof x;
      return x.draft === other.draft && x.node === other.node && x.waiting === other.waiting;
    }
    case 'working':
      return x.node === (y as typeof x).node;
    case 'waiting': {
      const other = y as typeof x;
      return x.node === other.node && x.cardId === other.cardId;
    }
  }
}

// ── Your messages ────────────────────────────────────────────────────────────

function OwnMessage({ message, showTime }: { message: ChatMessage; showTime: boolean }) {
  const chat = useChat();
  const deleted = isDeleted(message);
  const reply = replyOf(message);
  const files = messageFiles(message);
  return (
    <View style={{ alignItems: 'flex-end', marginTop: 8, gap: 4 }}>
      {deleted ? (
        <DeletedLine />
      ) : (
        <MessageMenu items={() => chat.menuFor(message)} disabled={Boolean(message.local)} onReact={(emoji) => chat.onReact(message, emoji)} preview={{ text: message.body, mine: true }} align="right">
          <View
            style={{
              alignSelf: 'flex-end',
              maxWidth: '84%',
              flexShrink: 1,
              overflow: 'hidden',
              backgroundColor: colors.bubbleOwn,
              borderRadius: radius.xl,
              borderBottomRightRadius: radius.bubbleTail,
              borderCurve: 'continuous',
              paddingHorizontal: 16,
              paddingVertical: 12,
              gap: 8,
              opacity: message.sending ? 0.7 : 1,
            }}>
            {reply ? <QuoteInBubble reply={reply} /> : null}
            {message.body ? (
              <AppText variant="ownBubble">
                {message.body}
              </AppText>
            ) : null}
          </View>
        </MessageMenu>
      )}
      {files.length && !deleted ? <MessageFiles message={message} files={files} align="right" /> : null}
      <Reactions message={message} align="right" />
      {message.failed ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Not sent. ${message.failed} Retry`} onPress={() => chat.onRetry(message)} hitSlop={8}>
          <AppText variant="time" style={{ color: colors.red }}>
            {message.failed} Tap to retry.
          </AppText>
        </Pressable>
      ) : showTime ? (
        <AppText variant="time">{message.sending ? 'Sending…' : clockTime(message.createdAt)}</AppText>
      ) : null}
    </View>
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
    <View style={{ borderRadius: radius.xl, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 8 }}>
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

function NodeHeader({ name, time }: { name: string; time: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 16, marginBottom: 6, marginLeft: 4, marginRight: space.xl }}>
      <AppText variant="nodeName" numberOfLines={1} style={{ flexShrink: 1 }}>
        {name}
      </AppText>
      <AppText variant="time" style={{ flexShrink: 0 }}>
        {time}
      </AppText>
    </View>
  );
}

function NodeMessage({ message, node, showHeader, tail, tools, cards }: { message: ChatMessage; node: NodeInfo | null; showHeader: boolean; tail: boolean; tools: MessageTool[]; cards: ApprovalCardItem[] }) {
  const chat = useChat();
  const renderLink = useRenderLink();
  const deleted = isDeleted(message);
  const files = deleted ? [] : messageFiles(message);
  const reply = replyOf(message);
  const source = withMentions(message.body, chat.nodesByHandle);
  return (
    <View style={{ marginTop: showHeader ? 0 : 8 }}>
      {showHeader ? <NodeHeader name={node?.name ?? 'Someone'} time={clockTime(message.createdAt)} /> : null}
      {deleted ? (
        <DeletedLine />
      ) : (
        <MessageMenu
          items={() => chat.menuFor(message)}
          disabled={Boolean(message.local)}
          onReact={(emoji) => chat.onReact(message, emoji)}
          preview={{ text: messagePreview(message), mine: false }}
          align="left"
          interactive={cards.length > 0 || files.length > 0 || hasLinks(message.body)}>
          <View style={[nodeBubble, { gap: 10 }]}>
            {cards.map((card) => (
              <ApprovalCard key={card.message.id} card={card} node={node} />
            ))}
            {reply ? <QuoteInBubble reply={reply} /> : null}
            {source ? <MarkdownView source={source} variant="chat" gap={10} onLink={chat.onLink} renderLink={renderLink} /> : null}
            {files.length ? <MessageFiles message={message} files={files} align="left" /> : null}
          </View>
        </MessageMenu>
      )}
      <Reactions message={message} align="left" />
      {tools.length ? <ToolsTrace message={message} tools={tools} face={tail ? node?.face : undefined} /> : tail ? <TailFace face={node?.face} /> : null}
    </View>
  );
}

/**
 * A node's bubble fills its row and clips to it, so nothing it holds can run
 * past the screen's edge.
 */
const nodeBubble = {
  alignSelf: 'stretch',
  minWidth: 0,
  overflow: 'hidden',
  backgroundColor: colors.bubbleNode,
  borderRadius: radius.xl,
  borderBottomLeftRadius: radius.bubbleTail,
  borderCurve: 'continuous',
  paddingHorizontal: 16,
  paddingVertical: 14,
} as const;

function TailFace({ face }: { face?: NodeInfo['face'] }) {
  return (
    <View style={{ marginTop: 10, marginLeft: 4 }}>
      <ChatFace appearance={face} size={36} />
    </View>
  );
}

/**
 * The tools a reply used, as one trace row ("Searched papers 7 times, saved
 * 6 files and 3 more ›") beside the node's face. Tapping it opens each tool
 * in the trace sheet.
 */
function ToolsTrace({ message, tools, face, live = false, draftId }: { message: ChatMessage | null; tools: readonly MessageTool[]; face?: NodeInfo['face']; live?: boolean; draftId?: string }) {
  const chat = useChat();
  const label = useMemo(() => toolsLabel(tools, live), [tools, live]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, marginLeft: 4, minHeight: 36 }}>
      {face ? <ChatFace appearance={face} size={36} state={live ? 'thinking' : 'idle'} animated={live} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <TraceRow label={label} onPress={() => chat.onOpenTrace(message, tools, live, draftId)} />
      </View>
    </View>
  );
}

// ── Cards, files, reactions ──────────────────────────────────────────────────

function MessageFiles({ message, files, align }: { message: ChatMessage; files: MessageFile[]; align: 'left' | 'right' }) {
  const chat = useChat();
  const images = files.filter(isImage);
  const others = files.filter((file) => !isImage(file));
  // Only the sender (I, or my node) can open a file; others see its name.
  const openable = message.authorAccountId === chat.meId;
  return (
    <View style={{ gap: 8, alignItems: align === 'right' ? 'flex-end' : 'stretch' }}>
      {others.map((file) => (
        <FileChip key={file.id} name={file.name} meta={fileMeta(file)} kind={isPdf(file) ? 'pdf' : 'file'} onPress={openable ? () => chat.onOpenFile(message, file) : undefined} />
      ))}
      {images.length ? (
        <ImageStack
          images={images.map((file) => ({ key: file.id, source: openable && !config.useMocks && !message.local ? { uri: originalUrl(file.id), headers: authHeaders() } : null }))}
          caption={images.length === 1 ? images[0]!.name : 'Screenshots'}
          onPress={openable ? () => chat.onOpenImages(message, images) : undefined}
        />
      ) : null}
    </View>
  );
}

function Reactions({ message, align }: { message: ChatMessage; align: 'left' | 'right' }) {
  const chat = useChat();
  const list = reactionsOf(message);
  if (!list.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6, justifyContent: align === 'right' ? 'flex-end' : 'flex-start' }}>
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
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 28, paddingHorizontal: 9, borderRadius: radius.pill, borderWidth: 1, borderColor: mine ? colors.glassLine : colors.line, backgroundColor: mine ? colors.segmentOn : colors.s1 }}>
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

function DraftMessage({ draft, node, waiting }: { draft: NodeLiveMessage; node: NodeInfo | null; waiting: boolean }) {
  const chat = useChat();
  const renderLink = useRenderLink();
  const tools: MessageTool[] = useMemo(() => draft.tools.map((tool) => ({ id: tool.id, name: tool.name, state: tool.state, summary: tool.summary ?? null })), [draft.tools]);
  // Waiting on your answer, it is not writing: its face rests and the waiting row says why.
  const writing = draft.endedAt === undefined && !waiting;
  return (
    <View>
      <NodeHeader name={node?.name ?? 'Node'} time={writing ? 'writing…' : 'now'} />
      {draft.text ? (
        <View style={nodeBubble}>
          <MarkdownView source={`${withMentions(draft.text, chat.nodesByHandle)}${writing ? ' ▍' : ''}`} variant="chat" gap={10} onLink={chat.onLink} renderLink={renderLink} streaming={writing} />
        </View>
      ) : null}
      {tools.length ? (
        <ToolsTrace message={null} tools={tools} face={node?.face} live={writing} draftId={draft.id} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: draft.text ? 10 : 0, marginLeft: 4 }}>
          <ChatFace appearance={node?.face} size={36} state={writing ? 'thinking' : 'idle'} animated={writing} />
          {!draft.text && writing ? draft.status ? (
            <AppText variant="callout" style={{ color: colors.mu }}>
              {draft.status}
            </AppText>
          ) : (
            <WorkingPhrase />
          ) : null}
        </View>
      )}
    </View>
  );
}

/**
 * "Thinking it through…": what a node working on your request shows until
 * its first words, a new phrase every few seconds (Ensemble Node's
 * `WorkingStatus`). The first phrase stays when Reduce Motion is on.
 */
function WorkingPhrase() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled || reduce) return;
      timer = setInterval(() => setIndex((current) => (current + 1) % WORKING_PHRASES.length), WORKING_PHRASE_MS);
    });
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, []);
  return (
    <AppText variant="callout" accessibilityLabel="Working on your request" accessibilityLiveRegion="polite" style={{ color: colors.mu, flexShrink: 1 }}>
      {`${WORKING_PHRASES[index]}…`}
    </AppText>
  );
}

/** A node is working on your request and has not written yet: its face, moving, and a working phrase. */
function WorkingRow({ node }: { node: NodeInfo | null }) {
  return (
    <View>
      <NodeHeader name={node?.name ?? 'Node'} time="now" />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 4 }}>
        <ChatFace appearance={node?.face} size={36} state="thinking" animated />
        <WorkingPhrase />
      </View>
    </View>
  );
}

/** A node waits for your answer on a card, then goes on by itself. Tapping it shows the card. Amber: it needs you. */
function WaitingRow({ node, cardId }: { node: NodeInfo | null; cardId: string | null }) {
  const chat = useChat();
  const content = (
    <>
      <ChatFace appearance={node?.face} size={36} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 7, height: 7, borderRadius: radius.capsule, backgroundColor: colors.amber }} />
          <AppText variant="callout" style={{ color: colors.amber, fontWeight: '600' }}>
            Waiting for your answer
          </AppText>
        </View>
        <AppText variant="caption">{cardId ? 'Then it goes on. Tap to see the question.' : 'Then it goes on by itself.'}</AppText>
      </View>
    </>
  );
  return (
    <View>
      <NodeHeader name={node?.name ?? 'Node'} time="now" />
      {cardId ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${node?.name ?? 'The node'} is waiting for your answer`}
          accessibilityHint="Shows the question"
          onPress={() => {
            haptics.tap();
            chat.onShowMessage(cardId);
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 4, minHeight: 44 }}>
          {content}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={`${node?.name ?? 'The node'} is waiting for your answer`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 4, minHeight: 44 }}>
          {content}
        </View>
      )}
    </View>
  );
}

/** Children of the composer area that need the chat (reply quote). */
export function ReplyChip({ title, excerpt, onClose }: { title: string; excerpt: string; onClose: () => void }): ReactNode {
  return (
    <View
      style={{
        marginHorizontal: 4,
        marginBottom: 6,
        minHeight: 52,
        borderTopLeftRadius: radius.pin,
        borderTopRightRadius: radius.pin,
        borderBottomLeftRadius: radius.bubbleTail,
        borderBottomRightRadius: radius.bubbleTail,
        borderCurve: 'continuous',
        backgroundColor: colors.menuBg,
        borderWidth: 1,
        borderColor: colors.glassLine,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingLeft: 14,
        paddingRight: 8,
        paddingVertical: 8,
      }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="quoteLabel">{title}</AppText>
        <AppText variant="filterLabel" numberOfLines={1} style={{ marginTop: 1, fontWeight: '400' }}>
          {excerpt}
        </AppText>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Stop replying" hitSlop={10} onPress={onClose} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="close" size={18} color={colors.mu} />
      </Pressable>
    </View>
  );
}
