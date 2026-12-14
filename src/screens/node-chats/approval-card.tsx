import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import type { Decision, DecideBody } from '@/api/hub/decisions';
import { decisionView } from '@/api/hub/decisions-view';
import { chatApprovalAnswers, useSettleApproval, webReason } from '@/api/node/approvals';
import {
  cardDecisionId,
  computerAnswered,
  computerChoices,
  computerDecision,
  computerSettled,
  computerWhere,
  runDecisionAnswered,
  runDecisionBody,
  runDecisionSettled,
  runDecisionTitle,
  runDecisionView,
  useAnswerCard,
  useLocalAnswers,
  withLocalAnswer,
  type LocalAnswer,
} from '@/api/node/approvals-decide';
import { approvalState, type ChatMessage } from '@/api/node/messages-schema';
import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { AskAnswers, ErrorText, ReplyBox } from '@/screens/needs-me/cards';
import { useDrafts } from '@/screens/needs-me/drafts';
import { PillButton } from '@/screens/needs-me/pill-button';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { useChat } from './chat-context';
import { MentionChip } from './mention-chip';
import type { ApprovalCardItem, NodeInfo } from './timeline';

/**
 * An approval card in a Node chat (design/04-node/15-crew-chat.png, the
 * allowed card at the top), answered where it is:
 *
 * - two-answer cards (tools, post, session…): their two buttons settle the card;
 * - a computer's question: its options in Ensemble Node's words and Don't allow;
 * - a run's question: its options or a typed answer, or Allow once and Don't allow;
 * - cards that need the web (a secret, a sign-in, an administrator password,
 *   captures, a request to edit) say why, and open the card there.
 *
 * Answered here, a card reads as answered at once; the server's own update
 * of the card replaces it when it arrives. Only the card's owner sees its
 * buttons. Amber marks what still needs you.
 */
export function ApprovalCard({ card, node }: { card: ApprovalCardItem; node: NodeInfo | null }) {
  const chat = useChat();
  const local = useLocalAnswers((s) => s.byCard[card.message.id]);
  const data = useMemo(() => withLocalAnswer(card.message.data, local), [card.message.data, local]);
  const message = useMemo<ChatMessage>(() => (data === card.message.data ? card.message : { ...card.message, data }), [card.message, data]);
  const state = approvalState(message) ?? 'pending';
  const mine = card.message.authorAccountId === chat.meId && !card.message.local;
  switch (data.type) {
    case 'computer':
      return <ComputerCard message={message} state={state} node={node} mine={mine} />;
    case 'run_decision':
      return <RunDecisionCard message={message} state={state} node={node} mine={mine} />;
    default:
      return <TwoAnswerCard message={message} state={state} node={node} mine={mine} />;
  }
}

type CardProps = { message: ChatMessage; state: 'pending' | 'allowed' | 'denied'; node: NodeInfo | null; mine: boolean };

/**
 * The card's frame (DESIGN_SPEC §5.2): a surface and a hairline, the same in every state. Colour is only in its marks
 * ("Needs you", the state mark), never on the edge.
 */
/** Set around a card shown inside the strip above the composer: the strip is its frame. */
export const InStrip = createContext(false);

function Frame({ children, label }: { state: CardProps['state']; working?: boolean; children: ReactNode; label?: string }) {
  const strip = useContext(InStrip);
  return (
    <View
      accessible={Boolean(label)}
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        padding: 10,
        paddingVertical: 8,
        borderRadius: radius.lg,
        borderCurve: 'continuous',
        borderWidth: strip ? 0 : StyleSheet.hairlineWidth,
        backgroundColor: strip ? 'transparent' : colors.s1,
        borderColor: colors.line,
      }}>
      {children}
    </View>
  );
}

function StateMark({ state }: { state: CardProps['state'] }) {
  const allowed = state === 'allowed';
  const pending = state === 'pending';
  return (
    // Waiting: the ask's own mark, muted (DESIGN_SPEC §3.2, §5.2); only "Needs you" is amber.
    <View style={{ width: 22, height: 22, borderRadius: radius.capsule, marginTop: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: allowed ? colors.green : pending ? 'transparent' : colors.s3 }}>
      <Icon name={allowed ? 'check' : pending ? 'ask' : 'close'} size={pending ? 16 : 13} color={allowed ? colors.bg : pending ? colors.mu : colors.tx2} />
    </View>
  );
}

function PrivateMark({ message }: { message: ChatMessage }) {
  return message.private ? (
    <View style={{ marginTop: 2 }}>
      <Icon name="lock" size={13} color={colors.mu} />
    </View>
  ) : null;
}

function NeedsYou({ children = 'Needs you' }: { children?: string }) {
  return (
    <AppText variant="caption" style={{ color: colors.amber, fontWeight: '600' }}>
      {children}
    </AppText>
  );
}

/** What a node tried, as it said it, view only. */
function CallWell({ text, label }: { text: string; label: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${text}`} style={{ backgroundColor: colors.codeWell, borderWidth: 1, borderColor: colors.line, borderRadius: radius.well, paddingVertical: 7, paddingHorizontal: 10, borderCurve: 'continuous' }}>
      <AppText variant="codeLine" numberOfLines={4} selectable>
        {text}
      </AppText>
    </View>
  );
}

function Place({ icon, name, value }: { icon: IconName; name: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${name}: ${value}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, minWidth: 0 }}>
      <Icon name={icon} size={13} color={colors.mu} />
      <AppText variant="caption" numberOfLines={1} style={{ flexShrink: 1 }}>
        {value}
      </AppText>
    </View>
  );
}

function Hint({ children }: { children: string }) {
  return <AppText variant="caption">{children}</AppText>;
}

function Buttons({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: 4 }}>{children}</View>;
}

/** Sends a card's decision and keeps its failure to show under it. Ensemble asking to confirm a risky allow first asks here, then sends again. */
function useCardDecision(message: ChatMessage) {
  const answer = useAnswerCard();
  const [error, setError] = useState<string | null>(null);
  const decisionId = cardDecisionId(message.data);
  const clearReply = useDrafts((s) => s.clear);
  const sending = useLocalAnswers((s) => Boolean(s.byCard[message.id])) && answer.isPending;

  function send(body: DecideBody, local: LocalAnswer) {
    if (!decisionId) return;
    setError(null);
    answer.mutate(
      { id: decisionId, message, body, local },
      {
        onSuccess: () => {
          haptics.success();
          clearReply(decisionId);
        },
        onError: (failure) => {
          if (body.decision === 'allow' && !body.confirmed && /^Confirm this/i.test(failure.message)) {
            Alert.alert('Allow this?', failure.message, [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Allow', onPress: () => send({ ...body, confirmed: true }, local) },
            ]);
            return;
          }
          haptics.error();
          setError(failure.message || "Couldn't send that. Try again.");
        },
      },
    );
  }

  return { decisionId, send, error, sending };
}

// ── A computer's question ────────────────────────────────────────────────────

function ComputerCard({ message, state, node, mine }: CardProps) {
  const data = message.data;
  const handle = node?.handle ?? 'node';
  const { decisionId, send, error, sending } = useCardDecision(message);
  const pending = state === 'pending';
  const choices = computerChoices(data);
  const where = computerWhere(data);
  const device = typeof data.deviceName === 'string' && data.deviceName.trim() ? data.deviceName.trim() : null;
  const call = typeof data.call === 'string' && data.call.trim() ? data.call.trim() : null;
  const settled = computerSettled(data);
  const answerable = pending && mine && Boolean(decisionId);

  if (!pending && settled) {
    return (
      <Frame state={state} label={`${settled.before} @${handle} ${settled.after}`}>
        <StateMark state={state} />
        <AppText variant="rowPreview" style={{ flex: 1, minWidth: 0, color: colors.tx2, lineHeight: 19 }}>
          {`${settled.before} `}
          <MentionChip handle={handle} face={node?.face} />
          {` ${settled.after}`}
        </AppText>
        <PrivateMark message={message} />
      </Frame>
    );
  }

  return (
    <Frame state={state}>
      <StateMark state={state} />
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <AppText variant="rowPreview" style={{ color: colors.tx, lineHeight: 19 }}>
          {message.body.trim() || `@${handle} wants to use your computer`}
        </AppText>
        {call ? <CallWell text={call} label="What it tried" /> : null}
        {where || device ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2 }}>
            {where ? <Place icon={where.icon} name={where.name} value={where.label} /> : null}
            {device ? <Place icon="computer" name="Computer" value={device} /> : null}
          </View>
        ) : null}
        {answerable ? (
          <>
            <NeedsYou />
            {/* The same answers, words and order as its Needs me card (needs-me/cards.tsx `ComputerButtons`). */}
            <AskAnswers
              disabled={sending}
              primary={choices[0] ? { label: choices[0].label, accessibilityLabel: `${choices[0].label}: ${message.body}`, onPress: () => send(computerDecision(choices[0]!.option), computerAnswered(choices[0]!.option)) } : { label: "Don't allow", accessibilityLabel: `Don't allow: ${message.body}`, onPress: () => send(computerDecision(null), computerAnswered(null)) }}
              secondary={choices[0] ? { label: "Don't allow", accessibilityLabel: `Don't allow: ${message.body}`, onPress: () => send(computerDecision(null), computerAnswered(null)) } : null}
              extras={choices.slice(1).map(({ option, label }) => ({ label, accessibilityLabel: `${label}: ${message.body}`, onPress: () => send(computerDecision(option), computerAnswered(option)) }))}
            />
            <Hint>{`@${handle} waits for your answer, then goes on by itself.`}</Hint>
            <ErrorText error={error} />
          </>
        ) : pending ? (
          <WebLine message={message} reason={mine ? 'This card cannot be answered from the phone.' : 'Only the node’s owner answers this.'} />
        ) : null}
      </View>
    </Frame>
  );
}

// ── A run's question ─────────────────────────────────────────────────────────

/** The run's question as Needs me's reply box takes it: its options, and a typed answer only when the server takes one (`custom`). */
function replyViewOf(decisionId: string, data: ChatMessage['data'], options: string[], custom: boolean, agent: string) {
  const row: Decision = {
    id: decisionId,
    source: 'ensemble',
    event: 'question',
    toolName: null,
    title: typeof data.title === 'string' ? data.title : '',
    detail: { options, allowCustom: custom },
    cwd: null,
    canAnswer: true,
    status: 'pending',
    requestedAt: '',
    expiresAt: '',
    origin: { agent },
  };
  return decisionView(row);
}

function RunDecisionCard({ message, state, node, mine }: CardProps) {
  const data = message.data;
  const handle = node?.handle ?? null;
  const { decisionId, send, error, sending } = useCardDecision(message);
  const pending = state === 'pending';
  const view = runDecisionView(data);
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  const command = typeof data.command === 'string' && data.command.trim() ? data.command.trim() : null;
  const folder = typeof data.cwd === 'string' && data.cwd.trim() ? data.cwd.trim() : null;
  const runTitle = typeof data.runTitle === 'string' && data.runTitle.trim() ? data.runTitle.trim() : null;
  const settled = runDecisionSettled(data, handle);
  const answerable = pending && mine && Boolean(decisionId);

  function answer(choice: { allow: boolean; answer?: string | null }) {
    const body = runDecisionBody(choice);
    if (choice.allow && view.kind !== 'on-computer' && view.confirm) {
      Alert.alert(choice.answer ? `Answer “${choice.answer}”?` : 'Allow it once?', 'This one is risky: a push, a path outside the folder, or trusting a folder.', [
        { text: 'Cancel', style: 'cancel' },
        { text: choice.answer ? 'Send it' : 'Allow once', onPress: () => send({ ...body, confirmed: true }, runDecisionAnswered(body)) },
      ]);
      return;
    }
    send(body, runDecisionAnswered(body));
  }

  if (!pending) {
    return (
      <Frame state={state} label={settled ?? 'Answered'}>
        <StateMark state={state} />
        <AppText variant="rowPreview" style={{ flex: 1, minWidth: 0, color: colors.tx2, lineHeight: 19 }}>
          {settled ?? 'Answered'}
        </AppText>
        <PrivateMark message={message} />
      </Frame>
    );
  }

  const agent = runDecisionTitle(data, handle).replace(/ (asks you|wants to run a command|asks for permission)$/, '');
  return (
    <Frame state={state}>
      <StateMark state={state} />
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <AppText variant="rowPreview" style={{ color: colors.tx2, lineHeight: 19 }}>
          {runDecisionTitle(data, handle)}
        </AppText>
        {title ? (
          <AppText variant="rowPreview" style={{ color: colors.tx, fontWeight: '600', lineHeight: 19 }} selectable>
            {title}
          </AppText>
        ) : null}
        {command ? <CallWell text={command} label="Command" /> : null}
        {folder || runTitle ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2 }}>
            {folder ? <Place icon="folder" name="Folder" value={folder} /> : null}
            {runTitle ? <Place icon="run" name="Run" value={`In the run “${runTitle}”`} /> : null}
          </View>
        ) : null}
        {answerable ? (
          <>
            <NeedsYou />
            {view.kind === 'on-computer' ? (
              // The server takes no answer to this one from a phone, allow or deny: only its computer answers it.
              <Hint>{`Approve this on ${view.computer}. It does not take this answer from the phone.`}</Hint>
            ) : view.kind === 'question' ? (
              <View style={{ opacity: sending ? 0.6 : 1 }} pointerEvents={sending ? 'none' : 'auto'}>
                {view.options.length || view.custom ? (
                  <ReplyBox
                    view={replyViewOf(decisionId!, data, view.options, view.custom, agent)}
                    onAnswer={(input) => answer({ allow: input.decision === 'allow', answer: input.reason ?? null })}
                  />
                ) : (
                  <Buttons>
                    <PillButton size="sm" tone="light" label="Continue" accessibilityLabel={`Continue: ${title}`} onPress={() => answer({ allow: true })} />
                  </Buttons>
                )}
                {view.recommended ? <Hint>{`Suggested: ${view.recommended}`}</Hint> : null}
                <Pressable accessibilityRole="button" onPress={() => answer({ allow: false })} hitSlop={8} style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', marginTop: 2 }}>
                  <AppText variant="caption" style={{ color: colors.tx2, fontWeight: '600' }}>
                    Skip, let the agent decide
                  </AppText>
                </Pressable>
              </View>
            ) : (
              // The same answers, words and order as its Needs me card (needs-me/cards.tsx `ApprovalButtons`).
              <AskAnswers
                disabled={sending}
                primary={{ label: 'Allow once', accessibilityLabel: `Allow once: ${command ?? title}`, onPress: () => answer({ allow: true }) }}
                secondary={{ label: "Don't allow", accessibilityLabel: `Don't allow: ${command ?? title}`, onPress: () => answer({ allow: false }) }}
              />
            )}
            {view.kind === 'on-computer' ? null : <Hint>The run waits for your answer, then goes on by itself.</Hint>}
            <ErrorText error={error} />
          </>
        ) : (
          <WebLine message={message} reason={mine ? 'This card cannot be answered from the phone.' : 'Only the person running it answers this.'} />
        )}
      </View>
    </Frame>
  );
}

// ── Two answers, or the web ──────────────────────────────────────────────────

/** A card answered on the web: why, and a way there. */
function WebLine({ message, reason }: { message: ChatMessage; reason: string }) {
  const chat = useChat();
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens this card in Ensemble Node on the web" onPress={() => chat.onOpenApproval(message)} style={{ gap: 2 }}>
      <NeedsYou>Needs you · Open on the web</NeedsYou>
      <AppText variant="caption">{reason}</AppText>
    </Pressable>
  );
}

function TwoAnswerCard({ message, state, node, mine }: CardProps) {
  const settle = useSettleApproval(message.roomId);
  const handle = node?.handle;
  const data = message.data;
  const type = typeof data.type === 'string' ? data.type : 'tools';
  const tool = Array.isArray(data.calls) ? (data.calls[0] as { name?: unknown } | undefined)?.name : undefined;
  const body = message.body;
  const named = typeof tool === 'string' && body.startsWith(tool) ? [tool, body.slice(tool.length)] : null;
  const text = named ? (
    <>
      <AppText style={{ color: colors.tx, fontWeight: '600' }}>{named[0]}</AppText>
      {named[1]}
    </>
  ) : (
    body
  );
  const pending = state === 'pending';
  const allowed = state === 'allowed';
  // Answered here when the server takes the answer from the phone; only the card's owner may.
  const answers = mine ? chatApprovalAnswers(message) : null;
  const working = pending && !answers && data.status === 'applying';
  const onWeb = pending && !answers && !working;
  // A failed answer, or the server's reason when the work did not go through (the card waits again).
  const error = settle.error?.message ?? (pending && typeof data.error === 'string' && data.error ? data.error : null);
  const tools = type === 'tools';
  // Settled: tools say Allowed / Not allowed, as in the crew mockup; other cards say what came of them.
  const closed = data.status === 'expired' || data.status === 'ended';
  const settledAs = allowed ? (tools ? 'Allowed' : 'Approved') : tools ? 'Not allowed' : closed ? 'Closed' : 'Not approved';
  const prefix = pending ? '' : allowed && tools ? 'Allowed ' : `${settledAs}: `;
  // "@browse-amazon needs you to sign in": the card's own words already name the node.
  const namesItself = Boolean(handle) && body.startsWith(`@${handle}`);

  return (
    <Frame state={state} working={working} label={answers || onWeb ? undefined : `${working ? 'Working on it' : settledAs}: ${handle ? `@${handle} ` : ''}${body}`}>
      <StateMark state={state} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <AppText variant="rowPreview" style={{ color: colors.tx2, lineHeight: 19 }}>
          {prefix}
          {handle && allowed && tools ? <MentionChip handle={handle} face={node?.face} /> : null}
          {allowed && tools ? ' to use ' : pending && !namesItself ? `${node?.name ?? 'A node'} asks: ` : ''}
          {text}
        </AppText>
        {working ? (
          <AppText variant="caption" style={{ color: colors.mu, fontWeight: '600' }}>
            Working on it…
          </AppText>
        ) : answers ? (
          <>
            <NeedsYou />
            <Buttons>
              <PillButton size="sm" tone="light" label={answers.approve} accessibilityLabel={`${answers.approve}: ${body}`} disabled={settle.isPending} onPress={() => settle.mutate({ message, decision: 'approve' })} />
              <PillButton size="sm" label={answers.discard} accessibilityLabel={`${answers.discard}: ${body}`} disabled={settle.isPending} onPress={() => settle.mutate({ message, decision: 'discard' })} />
            </Buttons>
            <ErrorText error={error} />
          </>
        ) : onWeb ? (
          <WebLine message={message} reason={mine ? webReason(data) : 'Only the node’s owner answers this.'} />
        ) : null}
      </View>
      {!pending ? <PrivateMark message={message} /> : null}
    </Frame>
  );
}
