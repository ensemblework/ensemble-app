import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, TextInput, View } from 'react-native';

import { applyArea, applyError, applySummary, type ApplyItem } from '@/api/hub/decisions-apply-view';
import { agentKindOf, type DecisionView } from '@/api/hub/decisions-view';
import { nodeCardAsk, type NodeCard } from '@/api/hub/decisions-node';
import { blockedQuestion, type WaitingTask } from '@/api/hub/decisions-waiting';
import { AppText } from '@/components/app-text';
import { Avatar, type AgentKind } from '@/components/avatar';
import { withHaptic } from '@/components/haptic-press';
import { Icon, type IconName } from '@/components/icon';
import { colors, radius, space, type } from '@/theme';
import { relativeTime } from '@/utils/relative-time';

import { useDrafts } from './drafts';
import { PillButton } from './pill-button';
import type { Answer } from './use-answer';

/**
 * Needs me cards (design/03-needs-me/01-needs-me.png, v3-n1-needs-me.html `.nmc`):
 * a request to allow, a question to reply to, a routine's change to apply, a
 * Node run's card, a blocked task, and a request only someone else answers.
 */

function CardShell({ children, amber = true }: { children: ReactNode; amber?: boolean }) {
  return (
    <View
      style={{
        marginHorizontal: space.screen,
        marginBottom: space.md,
        padding: space.lg,
        borderRadius: radius.needsCard,
        borderCurve: 'continuous',
        backgroundColor: colors.stepsBg,
        borderWidth: 1,
        borderColor: amber ? colors.amberEdge : colors.line,
      }}>
      {children}
    </View>
  );
}

/** The agent's logo, or a line icon when the agent is unknown (never an emoji or letters). */
export function AgentMark({ agent, icon = 'sparkle', size = 40 }: { agent: AgentKind | null; icon?: IconName; size?: number }) {
  if (agent) return <Avatar kind="agent" agent={agent} size={size} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.s3, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size * 0.45} color={colors.tx2} />
    </View>
  );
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

/** A command as the agent will run it. View only. */
export function CommandWell({ command, style }: { command: string; style?: object }) {
  return (
    <View
      style={[
        { marginTop: 10, backgroundColor: colors.codeWell, borderWidth: 1, borderColor: colors.line, borderRadius: radius.well, paddingVertical: 11, paddingHorizontal: 13, borderCurve: 'continuous' },
        style,
      ]}>
      <AppText variant="code" selectable accessibilityLabel={`Command: ${command}`}>
        <AppText variant="code" style={{ color: colors.mu2 }}>
          ${' '}
        </AppText>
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

/** Deny / Allow, and "Allow for this session" when the request may be allowed for its session. */
export function ApprovalButtons({ view, onAnswer, size = 'md' }: { view: DecisionView; onAnswer: (input: Answer) => void; size?: 'md' | 'lg' }) {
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
  const yes = view.yesNo ? 'Yes' : view.allowLabel;
  const no = view.yesNo ? 'No' : 'Deny';
  return (
    <>
      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: 13 }}>
        <PillButton grow size={size} label={no} accessibilityLabel={`${no}: ${view.headline}`} onPress={() => onAnswer({ decision: 'deny', scope: 'once' })} />
        <PillButton grow size={size} tone="light" label={yes} accessibilityLabel={`${yes}: ${view.headline}`} onPress={() => onAnswer({ decision: 'allow', scope: view.allowScope })} />
      </View>
      {view.sessionAllow ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Allow for this session: ${view.headline}`}
          hitSlop={10}
          onPress={() => onAnswer({ decision: 'allow', scope: 'session' })}
          style={{ alignItems: 'center', justifyContent: 'center', paddingTop: size === 'lg' ? 14 : 11, minHeight: 36 }}>
          <AppText variant={size === 'lg' ? 'rowPreview' : 'meta'}>Allow for this session</AppText>
        </Pressable>
      ) : null}
    </>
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

export function DecisionCard({ view, onAnswer, onOpen }: { view: DecisionView; onAnswer: (input: Answer) => void; onOpen: () => void }) {
  return (
    <CardShell>
      <CardHead
        mark={<AgentMark agent={view.agent} />}
        title={view.headline}
        meta={metaLine([...view.metaParts, relativeTime(view.requestedAt)])}
        onPress={onOpen}
      />
      <Ask>{view.ask}</Ask>
      {view.kind === 'approval' ? (
        <>
          {view.command ? <CommandWell command={view.command} /> : null}
          <ApprovalButtons view={view} onAnswer={onAnswer} />
        </>
      ) : (
        <ReplyBox view={view} onAnswer={onAnswer} />
      )}
      <ErrorLine id={view.id} />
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
      <CardHead mark={<AgentMark agent={null} icon="clock" />} title={item.title} meta={metaLine(['Waiting for Apply', applyArea(item)])} />
      <Ask>{summary}</Ask>
      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: 13 }}>
        <PillButton grow label="Dismiss" accessibilityLabel={`Dismiss ${summary}`} onPress={onDismiss} />
        <PillButton grow tone="light" label={earlier ? 'Apply again' : 'Apply'} accessibilityLabel={`Apply ${summary}`} onPress={onApply} />
      </View>
      <ErrorText error={error ?? (earlier ? `Last time: ${earlier}` : null)} />
    </CardShell>
  );
}

/** A Node run's card. It is answered in Ensemble Node on the web, where a sign-in is sealed for the computer. */
export function NodeSessionCard({ card, url, onOpen }: { card: NodeCard; url: string | null; onOpen: (url: string) => void }) {
  const agent = card.origin?.agent ?? null;
  return (
    <CardShell>
      <CardHead
        mark={<AgentMark agent={agentKindOf(agent)} />}
        title={agent ?? 'Your agent'}
        meta={metaLine([card.origin?.folder, card.origin?.computer, card.createdAt ? relativeTime(card.createdAt) : null])}
      />
      <Ask>{nodeCardAsk(card)}</Ask>
      {url ? (
        <View style={{ flexDirection: 'row', marginTop: 13 }}>
          <PillButton grow tone="light" label="Open in Ensemble Node" onPress={() => onOpen(url)} />
        </View>
      ) : (
        <AppText variant="caption" style={{ marginTop: space.md }}>
          Answer it in Ensemble Node on the web.
        </AppText>
      )}
    </CardShell>
  );
}

/** A board task that is blocked on the person. It is answered on the board. */
export function WaitingCard({ task }: { task: WaitingTask }) {
  return (
    <CardShell>
      <CardHead mark={<AgentMark agent={null} icon="flag" />} title={task.title} meta={metaLine(['Blocked', relativeTime(task.updatedAt)])} />
      <Ask>{blockedQuestion(task) ?? 'Waiting on you on the board.'}</Ask>
    </CardShell>
  );
}
