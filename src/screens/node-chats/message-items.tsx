import { createContext, memo, useContext, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { chatApprovalAnswers, useSettleApproval } from '@/api/node/approvals';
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
import { ToolCallRow } from '@/components/tool-call-row';
import { ErrorText } from '@/screens/needs-me/cards';
import { PillButton } from '@/screens/needs-me/pill-button';
import { colors, radius, space } from '@/theme';

import { ChatFace } from './face';
import { MessageMenu } from './message-menu';
import type { MenuAction } from './message-menu-types';
import { clockTime, hasLinks, toolsSummary, type ApprovalCardItem, type NodeInfo, type TimelineItem } from './timeline';

/** What the message pieces need from the chat: who I am, the room's nodes, and the actions. */
export type ChatContextValue = {
  meId: string;
  nodesByHandle: ReadonlyMap<string, NodeInfo>;
  menuFor: (message: ChatMessage) => { actions: MenuAction[]; reactions: { emoji: string; mine: boolean }[]; disabled: boolean };
  onReact: (message: ChatMessage, emoji: string) => void;
  onOpenFile: (message: ChatMessage, file: MessageFile) => void;
  onOpenImages: (message: ChatMessage, files: MessageFile[]) => void;
  onRetry: (message: ChatMessage) => void;
  onLink: (href: string) => void;
  /** A card waiting for you that needs more than its two answers: Needs me when it lists it, otherwise the chat on Ensemble Node's web. */
  onOpenApproval: (message: ChatMessage) => void;
};

export const ChatContext = createContext<ChatContextValue | null>(null);

/**
 * What a row that opens in place needs from the list: after it opened or
 * closed, its top before and now and its height (window coordinates), so
 * the list can keep it in view.
 */
export const RowContext = createContext<{ keepInView: (wasTop: number, nowTop: number, height: number) => void } | null>(null);

function useChat(): ChatContextValue {
  const value = useContext(ChatContext);
  if (!value) throw new Error('Message pieces need a ChatContext.');
  return value;
}

/** One list item of the conversation. Rows whose item did not change are not drawn again. */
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
      return <DraftMessage draft={item.draft} node={item.node} />;
  }
});

// ── Your messages ────────────────────────────────────────────────────────────

function OwnMessage({ message, showTime }: { message: ChatMessage; showTime: boolean }) {
  const chat = useChat();
  const menu = chat.menuFor(message);
  const deleted = isDeleted(message);
  const reply = replyOf(message);
  const files = messageFiles(message);
  return (
    <View style={{ alignItems: 'flex-end', marginTop: 8, gap: 4 }}>
      {deleted ? (
        <DeletedLine />
      ) : (
        <MessageMenu {...menu} onReact={(emoji) => chat.onReact(message, emoji)} preview={{ text: message.body, mine: true }} align="right">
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

/** A mention chip sits inside a line of text, where it cannot wrap: a long handle is cut short instead. */
const MENTION_MAX = 200;

function MentionChip({ handle, face }: { handle: string; face?: NodeInfo['face'] }) {
  return (
    <View
      accessibilityLabel={`@${handle}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', maxWidth: MENTION_MAX, backgroundColor: colors.inlineChip, borderRadius: radius.link, paddingLeft: 3, paddingRight: 8, paddingVertical: 1, transform: [{ translateY: 3 }] }}>
      <ChatFace appearance={face} size={16} />
      <AppText variant="chipTitle" numberOfLines={1} style={{ flexShrink: 1 }}>
        {handle}
      </AppText>
    </View>
  );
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
  const menu = chat.menuFor(message);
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
          {...menu}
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
      {tools.length ? <ToolsRow tools={tools} face={tail ? node?.face : undefined} /> : tail ? <TailFace face={node?.face} /> : null}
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
 * "Used 16 tools · Deep research, Search papers ⌄", and the tools one per
 * line when open. Opening or closing asks the list to keep the row in view
 * (in an inverted list a row grows upwards).
 */
function ToolsRow({ tools, face, live }: { tools: readonly MessageTool[]; face?: NodeInfo['face']; live?: boolean }) {
  const [open, setOpen] = useState(false);
  const row = useContext(RowContext);
  const box = useRef<ComponentRef<typeof View>>(null);
  const wasTop = useRef<number | null>(null);
  const summary = toolsSummary(tools);
  const noun = summary.count === 1 ? 'tool' : 'tools';

  function toggle() {
    if (!row || !box.current) {
      setOpen((value) => !value);
      return;
    }
    box.current.measureInWindow((_x, y) => {
      wasTop.current = y;
      setOpen((value) => !value);
    });
  }

  function onLayout() {
    const before = wasTop.current;
    if (before === null || !row) return;
    wasTop.current = null;
    box.current?.measureInWindow((_x, y, _width, height) => row.keepInView(before, y, height));
  }

  const header = (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${live ? 'Using' : 'Used'} ${summary.count} ${noun}: ${summary.names}${summary.failed ? `, ${summary.failed} failed` : ''}`}
      onPress={toggle}
      hitSlop={{ top: 10, bottom: 10 }}
      style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Icon name="paperclip" size={14} color={colors.mu} />
      <AppText variant="caption" style={{ color: colors.tx2, fontWeight: '600' }}>
        {`${live ? 'Using' : 'Used'} ${summary.count} ${noun}`}
      </AppText>
      <AppText variant="caption" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
        {`· ${summary.names}`}
      </AppText>
      {summary.failed ? (
        <AppText variant="caption" style={{ color: colors.red, fontWeight: '600' }}>
          {`· ${summary.failed} failed`}
        </AppText>
      ) : null}
      <Icon name={open ? 'chevronUp' : 'chevronDown'} size={13} color={colors.mu} />
    </Pressable>
  );
  return (
    <View ref={box} onLayout={onLayout} style={{ marginTop: 12 }}>
      {open ? (
        <View style={{ gap: 5 }}>
          <View style={{ flexDirection: 'row', marginLeft: 4, marginBottom: 3 }}>{header}</View>
          {tools.map((tool, index) => (
            <ToolCallRow key={`${tool.id}-${index}`} title={tool.name} detail={tool.summary ? `· ${tool.summary}` : tool.state === 'failed' ? '· Failed' : undefined} />
          ))}
          {face ? <TailFace face={face} /> : null}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: 4, minHeight: 36 }}>
          {face ? <ChatFace appearance={face} size={36} /> : null}
          {header}
        </View>
      )}
    </View>
  );
}

// ── Cards, files, reactions ──────────────────────────────────────────────────

/**
 * Whether Ensemble's Needs me lists this card: only what a node's run asks for
 * its agent (a sign-in or captures carrying the run's `jobId`). A node's own
 * requests are answered in its Node chat (hub-api `node/needs-me.ts`).
 */
function inNeedsMe(message: ChatMessage): boolean {
  const type = message.data.type;
  return (type === 'login' || type === 'media_preview') && typeof message.data.jobId === 'string';
}

function ApprovalCard({ card, node }: { card: ApprovalCardItem; node: NodeInfo | null }) {
  const chat = useChat();
  const settle = useSettleApproval(card.message.roomId);
  const handle = node?.handle;
  const data = card.message.data;
  const type = typeof data.type === 'string' ? data.type : 'tools';
  const tool = Array.isArray(data.calls) ? (data.calls[0] as { name?: unknown } | undefined)?.name : undefined;
  const body = card.message.body;
  const named = typeof tool === 'string' && body.startsWith(tool) ? [tool, body.slice(tool.length)] : null;
  const text = named ? (
    <>
      <AppText style={{ color: colors.tx, fontWeight: '600' }}>{named[0]}</AppText>
      {named[1]}
    </>
  ) : (
    body
  );
  const pending = card.state === 'pending';
  const allowed = card.state === 'allowed';
  // Answered here when the server takes the answer from the phone; only the card's owner may.
  const answers = card.message.authorAccountId === chat.meId && !card.message.local ? chatApprovalAnswers(card.message) : null;
  const working = pending && !answers && data.status === 'applying';
  const opensElsewhere = pending && !answers && !working;
  // A failed answer, or the server's reason when the work did not go through (the card waits again).
  const error = settle.error?.message ?? (pending && typeof data.error === 'string' && data.error ? data.error : null);
  const tools = type === 'tools';
  // Settled: tools say Allowed / Not allowed, as in the crew mockup; other cards say what came of them.
  const closed = data.status === 'expired' || data.status === 'ended';
  const settledAs = allowed ? (tools ? 'Allowed' : 'Approved') : tools ? 'Not allowed' : closed ? 'Closed' : 'Not approved';
  const prefix = pending ? '' : allowed && tools ? 'Allowed ' : `${settledAs}: `;

  function answer(decision: 'approve' | 'discard') {
    settle.mutate({ message: card.message, decision });
  }

  const content = (
    <>
      <View style={{ width: 22, height: 22, borderRadius: radius.capsule, marginTop: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: allowed ? colors.green : pending ? colors.amber : colors.s3 }}>
        <Icon name={allowed ? 'check' : pending ? 'clock' : 'close'} size={13} color={allowed || pending ? colors.bg : colors.tx2} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <AppText variant="rowPreview" style={{ color: colors.tx2, lineHeight: 19 }}>
          {prefix}
          {handle && allowed && tools ? <MentionChip handle={handle} face={node?.face} /> : null}
          {allowed && tools ? ' to use ' : pending ? `${node?.name ?? 'A node'} asks: ` : ''}
          {text}
        </AppText>
        {pending ? (
          <AppText variant="caption" style={{ color: working ? colors.mu : colors.amber, fontWeight: '600' }}>
            {working ? 'Working on it…' : answers ? 'Needs you' : inNeedsMe(card.message) ? 'Needs you · Open Needs me' : 'Needs you · Answer in Ensemble Node'}
          </AppText>
        ) : null}
        {answers ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: 4 }}>
            <PillButton
              size="sm"
              tone="light"
              label={answers.approve}
              accessibilityLabel={`${answers.approve}: ${body}`}
              disabled={settle.isPending}
              onPress={() => answer('approve')}
            />
            <PillButton size="sm" label={answers.discard} accessibilityLabel={`${answers.discard}: ${body}`} disabled={settle.isPending} onPress={() => answer('discard')} />
          </View>
        ) : null}
        {answers ? <ErrorText error={error} /> : null}
      </View>
      {!pending ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
          {card.message.private ? <Icon name="lock" size={13} color={colors.mu} /> : null}
        </View>
      ) : null}
    </>
  );

  const frame = {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    backgroundColor: allowed ? colors.approvalBg : pending && !working ? colors.amberGlow : colors.s1,
    borderColor: allowed ? colors.approvalLine : pending && !working ? colors.amberLine : colors.line,
  } as const;

  // A card answered here holds its own buttons; one answered elsewhere opens there when tapped.
  if (answers) return <View style={frame}>{content}</View>;
  if (!opensElsewhere) {
    const state = working ? 'Working on it' : settledAs;
    return (
      <View accessible accessibilityLabel={`${state}: ${handle ? `@${handle} ` : ''}${body}`} style={frame}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Needs you: ${handle ? `@${handle} ` : ''}${body}`}
      accessibilityHint={inNeedsMe(card.message) ? 'Opens Needs me' : 'Opens this chat in Ensemble Node on the web'}
      onPress={() => chat.onOpenApproval(card.message)}
      style={frame}>
      {content}
    </Pressable>
  );
}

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

function DraftMessage({ draft, node }: { draft: NodeLiveMessage; node: NodeInfo | null }) {
  const chat = useChat();
  const renderLink = useRenderLink();
  const tools: MessageTool[] = draft.tools.map((tool) => ({ id: tool.id, name: tool.name, state: tool.state || 'ok', summary: tool.summary ?? null }));
  const writing = draft.endedAt === undefined;
  return (
    <View>
      <NodeHeader name={node?.name ?? 'Node'} time={writing ? 'writing…' : 'now'} />
      {draft.text ? (
        <View style={nodeBubble}>
          <MarkdownView source={`${withMentions(draft.text, chat.nodesByHandle)}${writing ? ' ▍' : ''}`} variant="chat" gap={10} onLink={chat.onLink} renderLink={renderLink} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 4 }}>
          <ChatFace appearance={node?.face} size={36} state="thinking" animated />
          <AppText variant="callout" style={{ color: colors.mu }}>
            {draft.status ?? (tools.length ? `Using ${tools[tools.length - 1]!.name}…` : 'Thinking…')}
          </AppText>
        </View>
      )}
      {draft.text && tools.length ? <ToolsRow tools={tools} face={node?.face} live={writing} /> : null}
      {draft.text && !tools.length ? (
        <View style={{ marginTop: 10, marginLeft: 4 }}>
          <ChatFace appearance={node?.face} size={36} state={writing ? 'thinking' : 'idle'} animated={writing} />
        </View>
      ) : null}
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
