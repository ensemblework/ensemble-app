import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { applyArea, applyError, applySummary, type ApplyItem } from '@/api/hub/decisions-apply-view';
import { agentKindOf, type DecisionView } from '@/api/hub/decisions-view';
import { nodeCardAnswers, nodeCardAsk, type NodeCard } from '@/api/hub/decisions-node';
import { blockedQuestion, type WaitingTask } from '@/api/hub/decisions-waiting';
import { webReason } from '@/api/node/approvals';
import { faceOf, useNodeBootstrap } from '@/api/node/bootstrap';
import { AppText } from '@/components/app-text';
import { Avatar, type AgentKind } from '@/components/avatar';
import { withHaptic } from '@/components/haptic-press';
import { Icon, type IconName } from '@/components/icon';
import { colors, radius, space, type } from '@/theme';
import { relativeTime } from '@/utils/relative-time';
import { ChatFace } from '@/screens/node-chats/face';

import { useDrafts } from './drafts';
import { PillButton } from './pill-button';
import type { Answer } from './use-answer';

/**
 * Needs me cards (design/03-needs-me/01-needs-me.png, v3-n1-needs-me.html `.nmc`):
 * a request to allow, a question to reply to, a node's computer question, a
 * routine's change to apply, a card a node waits on, a blocked task, and a
 * request only someone else answers. What a node asks names the node (its
 * face) and opens its chat in the app.
 */

/** A Needs me card: a surface and a hairline, as an ask's card in its chat (DESIGN_SPEC §5.2); never a coloured edge. */
function CardShell({ children }: { children: ReactNode; amber?: boolean }) {
  return (
    <View
      style={{
        marginHorizontal: space.screen,
        marginBottom: space.md,
        padding: space.lg,
        borderRadius: radius.needsCard,
        borderCurve: 'continuous',
        backgroundColor: colors.stepsBg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.line,
      }}>
      {children}
    </View>
  );
}

/** The agent's logo, or a line icon when the agent is unknown (never an emoji or letters). */
export function AgentMark({ agent, icon = 'ensemble', size = 40 }: { agent: AgentKind | null; icon?: IconName; size?: number }) {
  if (agent) return <Avatar kind="agent" agent={agent} size={size} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.s3, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size * 0.45} color={colors.tx2} />
    </View>
  );
}

/** A node's face, from its stored avatar or, by its handle, from Ensemble Node's start-up data. */
export function NodeMark({ slug, avatar, size = 40 }: { slug?: string; avatar?: unknown; size?: number }) {
  const boot = useNodeBootstrap();
  const stored = avatar ?? boot.data?.nodes.find((node) => node.slug === slug)?.avatar;
  if (!stored) return <AgentMark agent={null} size={size} />;
  return <ChatFace appearance={faceOf(stored)} size={size} />;
}

function CardHead({ mark, title, meta, onPress, label }: { mark: ReactNode; title: string; meta: string; onPress?: () => void; label?: string }) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={withHaptic(onPress)}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label ?? `${title}, ${meta}`}
      accessibilityHint={onPress ? 'Opens the details' : undefined}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      {mark}
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="rowTitle" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" numberOfLines={1} style={{ marginTop: 2 }}>
          {meta}
        </AppText>
      </View>
    </Pressable>
  );
}

function Ask({ children }: { children: string }) {
  return (
    <AppText variant="callout" style={{ marginTop: 13 }} selectable>
      {children}
    </AppText>
  );
}

/** A command as the agent will run it (`plain`: what a node tried, as it said it, with no prompt). View only. */
export function CommandWell({ command, style, plain = false }: { command: string; style?: object; plain?: boolean }) {
  return (
    <View
      style={[
        { marginTop: 10, backgroundColor: colors.codeWell, borderWidth: 1, borderColor: colors.line, borderRadius: radius.well, paddingVertical: 11, paddingHorizontal: 13, borderCurve: 'continuous' },
        style,
      ]}>
      <AppText variant="code" selectable accessibilityLabel={`${plain ? 'What it tried' : 'Command'}: ${command}`}>
        {plain ? null : (
          <AppText variant="code" style={{ color: colors.mu2 }}>
            ${' '}
          </AppText>
        )}
        {command}
      </AppText>
    </View>
  );
}

/** Why an answer failed, under its card. Read out by VoiceOver and TalkBack when it appears. */
export function ErrorText({ error, center }: { error: string | null | undefined; center?: boolean }) {
  useEffect(() => {
    if (error && process.env.EXPO_OS === 'ios') AccessibilityInfo.announceForAccessibility(error);
  }, [error]);
  if (!error) return null;
  return (
    <AppText variant="caption" accessibilityLiveRegion="polite" style={{ color: colors.red, marginTop: space.sm, textAlign: center ? 'center' : undefined }}>
      {error}
    </AppText>
  );
}

function ErrorLine({ id }: { id: string }) {
  const error = useDrafts((s) => s.errors[id]);
  return <ErrorText error={error} />;
}

export function metaLine(parts: readonly (string | null | undefined)[]): string {
  return parts.filter(Boolean).join(' · ');
}

/** One answer of an ask: its words, what it sends, and what VoiceOver reads. */
export type AskAnswer = { label: string; onPress: () => void; accessibilityLabel: string };

/**
 * The answers of an ask, the same on its card in a Node chat and in Needs me (DESIGN_SPEC §5.2): one row,
 * right-aligned, wrapping on a narrow card. Left to right: the quiet extras ("Only this mission", "Allow for this
 * session"), the secondary ("Don't allow"), and the primary, the allow the card leads with.
 */
export function AskAnswers({ primary, secondary, extras = [], disabled, size = 'md' }: { primary: AskAnswer; secondary?: AskAnswer | null; extras?: readonly AskAnswer[]; disabled?: boolean; size?: 'md' | 'lg' }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: space.sm, marginTop: 13, opacity: disabled ? 0.6 : 1 }} pointerEvents={disabled ? 'none' : 'auto'}>
      {extras.map((extra) => (
        <Pressable key={extra.label} accessibilityRole="button" accessibilityLabel={extra.accessibilityLabel} hitSlop={8} onPress={extra.onPress} style={{ minHeight: 36, paddingHorizontal: space.sm, justifyContent: 'center' }}>
          <AppText variant={size === 'lg' ? 'rowPreview' : 'meta'}>{extra.label}</AppText>
        </Pressable>
      ))}
      {secondary ? <PillButton size={size} label={secondary.label} accessibilityLabel={secondary.accessibilityLabel} onPress={secondary.onPress} /> : null}
      <PillButton size={size} tone="light" label={primary.label} accessibilityLabel={primary.accessibilityLabel} onPress={primary.onPress} />
    </View>
  );
}

/** Don't allow / Allow once, and "Allow for this session" when the request may be allowed for its session (the chat card's words). */
export function ApprovalButtons({ view, onAnswer, size = 'md' }: { view: DecisionView; onAnswer: (input: Answer) => void; size?: 'md' | 'lg' }) {
  if (view.computerAsk) return <ComputerButtons view={view} onAnswer={onAnswer} size={size} />;
  if (view.onComputer) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 13 }}>
        <Icon name="computer" size={16} color={colors.mu} />
        <AppText variant="callout" style={{ color: colors.mu, flex: 1 }}>
          {view.onComputer}
        </AppText>
      </View>
    );
  }
  const yes = view.yesNo ? 'Yes' : view.allowLabel === 'Allow' ? 'Allow once' : view.allowLabel;
  const no = view.yesNo ? 'No' : "Don't allow";
  return (
    <AskAnswers
      size={size}
      primary={{ label: yes, accessibilityLabel: `${yes}: ${view.headline}`, onPress: () => onAnswer({ decision: 'allow', scope: view.allowScope }) }}
      secondary={{ label: no, accessibilityLabel: `${no}: ${view.headline}`, onPress: () => onAnswer({ decision: 'deny', scope: 'once' }) }}
      extras={view.sessionAllow ? [{ label: 'Allow for this session', accessibilityLabel: `Allow for this session: ${view.headline}`, onPress: () => onAnswer({ decision: 'allow', scope: 'session' }) }] : []}
    />
  );
}

/** A node's computer question: its lasting answer first (Ensemble Node's), Don't allow, and its other answers quiet. Each allow sends its option as the reason. */
function ComputerButtons({ view, onAnswer, size }: { view: DecisionView; onAnswer: (input: Answer) => void; size: 'md' | 'lg' }) {
  const [first, ...others] = view.computerAsk?.choices ?? [];
  const allow = (option: string) => onAnswer({ decision: 'allow', scope: 'once', reason: option });
  const deny = { label: "Don't allow", accessibilityLabel: `Don't allow: ${view.ask}`, onPress: () => onAnswer({ decision: 'deny', scope: 'once' }) };
  if (!first) return <AskAnswers size={size} primary={deny} />;
  return (
    <AskAnswers
      size={size}
      primary={{ label: first.label, accessibilityLabel: `${first.label}: ${view.ask}`, onPress: () => allow(first.option) }}
      secondary={deny}
      extras={others.map((choice) => ({ label: choice.label, accessibilityLabel: `${choice.label}: ${view.ask}`, onPress: () => allow(choice.option) }))}
    />
  );
}

/** "Open chat ›": a node's request in its chat in the app, where its card is. */
export function OpenChatLink({ name, onOpenChat }: { name: string; onOpenChat: () => void }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Open the chat with ${name}`}
      onPress={withHaptic(onOpenChat)}
      hitSlop={8}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 36, marginTop: 4 }}>
      <AppText variant="meta" style={{ color: colors.tx2, fontWeight: '500' }}>
        Open chat
      </AppText>
      <Icon name="chevronRight" size={12} color={colors.tx2} />
    </Pressable>
  );
}

/** A question's options, and a typed reply with the orange send button. */
export function ReplyBox({ view, onAnswer }: { view: DecisionView; onAnswer: (input: Answer) => void }) {
  const reply = useDrafts((s) => s.replies[view.id] ?? '');
  const picks = useDrafts((s) => s.picks[view.id]);
  const setReply = useDrafts((s) => s.setReply);
  const togglePick = useDrafts((s) => s.togglePick);
  const picked = picks ?? [];
  const typed = reply.trim();
  const canSend = typed.length > 0 || (view.multiSelect && picked.length > 0);
  const send = () => {
    if (!canSend) return;
    onAnswer({ decision: 'allow', reason: typed || picked.join(', ') });
  };
  return (
    <>
      {view.options.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md }}>
          {view.options.map((option) => (
            <PillButton
              key={option}
              size="chip"
              label={option}
              selected={view.multiSelect && picked.includes(option)}
              accessibilityLabel={view.multiSelect ? option : `Reply ${option}`}
              onPress={() => (view.multiSelect ? togglePick(view.id, option) : onAnswer({ decision: 'allow', reason: option }))}
            />
          ))}
        </View>
      ) : null}
      {view.typed || view.multiSelect ? (
        <View
          style={{
            marginTop: space.md,
            minHeight: 44,
            paddingVertical: 5,
            borderRadius: radius.capsule,
            backgroundColor: colors.segment,
            borderWidth: 1,
            borderColor: colors.line,
            flexDirection: 'row',
            alignItems: 'center',
            paddingLeft: space.lg,
            paddingRight: 5,
          }}>
          {view.typed ? (
            <TextInput
              value={reply}
              onChangeText={(text) => setReply(view.id, text)}
              placeholder="Reply…"
              placeholderTextColor={colors.mu2}
              accessibilityLabel={`Reply to ${view.agentName}`}
              returnKeyType="send"
              onSubmitEditing={send}
              maxLength={500}
              style={{ flex: 1, fontSize: type.callout.fontSize, color: colors.tx, paddingVertical: 0 }}
            />
          ) : (
            <AppText variant="callout" style={{ flex: 1, color: picked.length ? colors.tx : colors.mu2 }} numberOfLines={1}>
              {picked.length ? picked.join(', ') : 'Pick one or more'}
            </AppText>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send reply"
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            onPress={send}
            hitSlop={6}
            style={({ pressed }) => ({ width: 34, height: 34, borderRadius: radius.capsule, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.75 : 1 })}>
            <Icon name="send" size={17} color={colors.bg} />
          </Pressable>
        </View>
      ) : null}
      {view.yesNo ? <ApprovalButtons view={view} onAnswer={onAnswer} /> : null}
    </>
  );
}

export function DecisionCard({ view, onAnswer, onOpen, onOpenChat }: { view: DecisionView; onAnswer: (input: Answer) => void; onOpen: () => void; onOpenChat: () => void }) {
  return (
    <CardShell>
      <CardHead
        mark={view.node && !view.agent ? <NodeMark slug={view.node.slug} /> : <AgentMark agent={view.agent} />}
        title={view.headline}
        meta={metaLine([...view.metaParts, relativeTime(view.requestedAt)])}
        onPress={onOpen}
      />
      <Ask>{view.ask}</Ask>
      {view.kind === 'approval' ? (
        <>
          {view.command ? <CommandWell command={view.command} /> : null}
          {view.computerAsk?.call ? <CommandWell command={view.computerAsk.call} plain /> : null}
          <ApprovalButtons view={view} onAnswer={onAnswer} />
        </>
      ) : (
        <ReplyBox view={view} onAnswer={onAnswer} />
      )}
      <ErrorLine id={view.id} />
      {view.node ? <OpenChatLink name={view.node.name} onOpenChat={onOpenChat} /> : null}
    </CardShell>
  );
}

/** Someone else in a shared space answers this one. Shown, not counted. */
export function ObserveCard({ view }: { view: DecisionView }) {
  return (
    <CardShell amber={false}>
      <CardHead mark={<AgentMark agent={view.agent} />} title={view.headline} meta={metaLine([...view.metaParts, relativeTime(view.requestedAt)])} />
      <Ask>{view.ask}</Ask>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.md }}>
        <Icon name="lock" size={13} color={colors.mu2} />
        <AppText variant="caption" style={{ color: colors.mu2, flex: 1 }}>
          Only the person running it can answer this.
        </AppText>
      </View>
    </CardShell>
  );
}

export function ApplyCard({ item, error, onApply, onDismiss }: { item: ApplyItem; error: string | null; onApply: () => void; onDismiss: () => void }) {
  const summary = applySummary(item);
  const earlier = applyError(item);
  return (
    <CardShell>
      <CardHead mark={<AgentMark agent={null} icon="routine" />} title={item.title} meta={metaLine(['Waiting for Apply', applyArea(item)])} />
      <Ask>{summary}</Ask>
      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: 13 }}>
        <PillButton grow label="Dismiss" accessibilityLabel={`Dismiss ${summary}`} onPress={onDismiss} />
        <PillButton grow tone="light" label={earlier ? 'Apply again' : 'Apply'} accessibilityLabel={`Apply ${summary}`} onPress={onApply} />
      </View>
      <ErrorText error={error ?? (earlier ? `Last time: ${earlier}` : null)} />
    </CardShell>
  );
}

/**
 * A card a node waits on: its node, what it asks, its own words. Two answers
 * (tools, a post, a session…) are given here; anything else opens the chat in
 * the app, at the card, and says when the card itself needs the web.
 */
export function NodeCardRow({ card, onSettle, onOpenChat }: { card: NodeCard; onSettle: (decision: 'approve' | 'discard') => void; onOpenChat: () => void }) {
  const node = card.node ?? null;
  const answers = nodeCardAnswers(card);
  const room = card.room?.title ?? null;
  const title = node?.name ?? card.origin?.agent ?? 'Your node';
  const body = (card.body ?? '').trim();
  const ask = nodeCardAsk(card);
  const web = !answers && WEB_ONLY.has(card.data?.type ?? '');
  return (
    <CardShell>
      <CardHead
        mark={node ? <NodeMark avatar={node.avatar ?? {}} slug={node.slug} /> : <AgentMark agent={agentKindOf(card.origin?.agent)} />}
        title={title}
        meta={metaLine([room && room !== title ? room : null, card.origin?.computer, card.createdAt ? relativeTime(card.createdAt) : null])}
      />
      <Ask>{ask}</Ask>
      {body && body !== ask ? (
        <AppText variant="rowPreview" numberOfLines={3} style={{ marginTop: 6 }}>
          {body}
        </AppText>
      ) : null}
      {answers ? (
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: 13 }}>
          <PillButton grow label={answers.discard} accessibilityLabel={`${answers.discard}: ${ask}`} onPress={() => onSettle('discard')} />
          <PillButton grow tone="light" label={answers.approve} accessibilityLabel={`${answers.approve}: ${ask}`} onPress={() => onSettle('approve')} />
        </View>
      ) : (
        <>
          {web ? (
            <AppText variant="caption" style={{ marginTop: space.md }}>
              {webReason(card.data ?? {})}
            </AppText>
          ) : null}
          <View style={{ flexDirection: 'row', marginTop: 13 }}>
            <PillButton grow tone="light" label="Open chat" accessibilityLabel={`Open the chat with ${title}`} onPress={onOpenChat} />
          </View>
        </>
      )}
      <ErrorLine id={card.id} />
      {answers ? <OpenChatLink name={title} onOpenChat={onOpenChat} /> : null}
    </CardShell>
  );
}

/** Cards answered on Ensemble Node's web: their chat in the app says why and opens them there. */
const WEB_ONLY = new Set(['secret', 'login', 'sudo', 'media_preview', 'post', 'peer_request', 'device_code', 'live']);

/** A board task that is blocked on the person. It is answered on the board. */
export function WaitingCard({ task }: { task: WaitingTask }) {
  return (
    <CardShell>
      <CardHead mark={<AgentMark agent={null} icon="flag" />} title={task.title} meta={metaLine(['Blocked', relativeTime(task.updatedAt)])} />
      <Ask>{blockedQuestion(task) ?? 'Waiting on you on the board.'}</Ask>
    </CardShell>
  );
}
