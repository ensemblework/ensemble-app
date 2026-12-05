import * as WebBrowser from 'expo-web-browser';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { turnFileText, useTurnRun, type TurnFile } from '@/api/hub/threads';
import { AllowCard } from '@/components/allow-card';
import { AgentBubble } from '@/components/chat-bubble';
import { CopyButton } from '@/components/copy-button';
import { AppText } from '@/components/app-text';
import { FileChip } from '@/components/file-chip';
import { Icon, type IconName } from '@/components/icon';
import { MarkdownView } from '@/components/markdown-view';
import { colors, radius, space } from '@/theme';

import { engineLabel } from './agent-mark';
import { imagesCaption, turnSteps, type Artifact, type AskView, type TurnSteps } from './thread-model';

/** Your message, on the right in grey. A message still on its way is dimmed. */
export function MyMessage({ text, pending }: { text: string; pending: boolean }) {
  return (
    <View style={{ opacity: pending ? 0.6 : 1 }} accessibilityLabel={pending ? `You, sending: ${text}` : `You: ${text}`}>
      <AgentBubble mine>{text}</AgentBubble>
    </View>
  );
}

/** A Claude-style row over a reply: a line icon, muted words and a chevron that opens what is under it. */
function StepRow({ icon, text, open, onPress, label, busy = false }: { icon: IconName; text: string; open: boolean; onPress?: () => void; label: string; busy?: boolean }) {
  return (
    <Pressable
      // A row that opens nothing (no steps to show, the running step) is read as text, not as a dimmed button.
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={onPress ? { expanded: open } : undefined}
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34, alignSelf: 'flex-start', maxWidth: '100%', opacity: pressed ? 0.6 : 1 })}>
      {busy ? <ActivityIndicator size="small" color={colors.mu} style={{ width: 18 }} /> : <Icon name={icon} size={17} color={colors.mu} />}
      <AppText variant="stepRow" numberOfLines={1} style={{ flexShrink: 1 }}>
        {text}
      </AppText>
      {onPress ? <Icon name={open ? 'chevronDown' : 'chevronRight'} size={12} color={colors.mu} /> : null}
    </Pressable>
  );
}

/** What the agent thought, under its row: muted, with a hairline down the left. */
function ThoughtText({ text }: { text: string }) {
  return (
    <AppText variant="callout" selectable style={{ color: colors.mu, borderLeftWidth: 2, borderLeftColor: colors.line, paddingLeft: space.md, marginLeft: 8 }}>
      {text}
    </AppText>
  );
}

/** Each tool call as a line: done, failed or still running. */
function StepLines({ lines }: { lines: TurnSteps['lines'] }) {
  return (
    <View style={{ gap: 2, paddingLeft: 8, borderLeftWidth: 2, borderLeftColor: colors.line, marginLeft: 8 }}>
      {lines.map((line) => (
        <View key={line.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: 6, paddingVertical: 4 }}>
          <Icon name={line.ok === false ? 'failed' : line.ok === null ? 'circle' : 'check'} size={12} color={line.ok === false ? colors.red : line.ok === null ? colors.blue : colors.mu2} />
          <AppText variant="caption" numberOfLines={1} style={{ flex: 1, color: colors.tx2 }}>
            {line.text}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** "Thought for 4s ›": opens what the agent thought. */
export function ThoughtRow({ seconds, text }: { seconds: number; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      <StepRow
        icon="thought"
        text={`Thought for ${seconds}s`}
        open={open}
        onPress={text ? () => setOpen((value) => !value) : undefined}
        label={`Thought for ${seconds} seconds.${text ? ` ${open ? 'Hide' : 'Show'} thinking` : ''}`}
      />
      {open ? <ThoughtText text={text} /> : null}
    </View>
  );
}

/** "Used 6 tools · Read 5 files ›" while the turn works, and the step still running under it. */
export function StepsCard({ steps }: { steps: TurnSteps }) {
  const [open, setOpen] = useState(false);
  const noun = steps.count === 1 ? 'tool' : 'tools';
  const text = `Used ${steps.count} ${noun}${steps.detail ? ` · ${steps.detail}` : ''}`;
  return (
    <View style={{ gap: space.xs }}>
      {steps.count ? (
        <StepRow
          icon="tools"
          text={text}
          open={open}
          onPress={steps.lines.length ? () => setOpen((value) => !value) : undefined}
          label={`${text}${steps.current ? `. Now: ${steps.current}` : ''}. ${open ? 'Hide' : 'Show'} steps`}
        />
      ) : null}
      {open ? <StepLines lines={steps.lines} /> : null}
      {steps.current ? <StepRow icon="tools" busy text={steps.current} open={false} label={`Now: ${steps.current}`} /> : null}
    </View>
  );
}

/**
 * "Worked for 3m · 12 tool calls ›" over a finished reply. Opening it reads
 * the turn's steps once: what it thought and each tool it used.
 */
export function WorkedRow({ text, runId }: { text: string; runId: string | null }) {
  const [open, setOpen] = useState(false);
  const run = useTurnRun(open ? runId : null, false);
  const steps = useMemo(() => (run.data ? turnSteps(run.data, false) : null), [run.data]);
  return (
    <View style={{ gap: space.xs }}>
      <StepRow icon="tools" text={text} open={open} busy={open && run.isLoading} onPress={runId ? () => setOpen((value) => !value) : undefined} label={`${text}.${runId ? ` ${open ? 'Hide' : 'Show'} steps` : ''}`} />
      {open && run.isError ? <NoteLine text="Couldn't read the steps." tone="muted" /> : null}
      {open && steps ? (
        <View style={{ gap: space.sm }}>
          {steps.thought?.text ? <ThoughtText text={steps.thought.text} /> : null}
          {steps.lines.length ? <StepLines lines={steps.lines} /> : null}
          {!steps.thought?.text && !steps.lines.length ? <NoteLine text="No steps were recorded." tone="muted" /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** The blinking block at the end of a reply that is still arriving. */
function Caret() {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.15, { duration: 520 }), -1, true);
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no" style={[{ width: 8, height: 16, borderRadius: radius.caret, backgroundColor: colors.tx, marginTop: 4 }, style]} />;
}

/**
 * The agent's answer on the whole canvas, as the Claude and Codex iPhone
 * apps draw it: no bubble, Markdown with tables, code, images and Ensemble
 * pages as cards. View only; Copy under a finished answer.
 */
export function AgentReply({ text, streaming }: { text: string; streaming: boolean }) {
  return (
    <View accessibilityLiveRegion={streaming ? 'polite' : 'none'} style={{ gap: space.sm }}>
      <MarkdownView source={text} variant="reply" streaming={streaming} onLink={(href) => void WebBrowser.openBrowserAsync(href)} />
      {streaming ? <Caret /> : (
        <View style={{ flexDirection: 'row', marginLeft: -4 }}>
          <CopyButton text={text} label="Copy the reply" showWord />
        </View>
      )}
    </View>
  );
}

export function NoteLine({ text, tone }: { text: string; tone: 'muted' | 'error' }) {
  return (
    <AppText variant="meta" accessibilityRole={tone === 'error' ? 'alert' : undefined} style={{ paddingHorizontal: 4, color: tone === 'error' ? colors.red : colors.mu }}>
      {text}
    </AppText>
  );
}

/**
 * Open a file the turn left: Markdown and code in the view-only sheet; other
 * text through the system share sheet, never inside the app.
 */
async function openArtifact(jobId: string, artifact: Artifact) {
  if (artifact.open === 'view') {
    router.push({ pathname: '/file/[id]', params: { id: jobId, source: 'job', path: artifact.path } });
    return;
  }
  if (artifact.open !== 'share') return;
  try {
    const content = await turnFileText(jobId, artifact.path);
    if (content == null) throw new Error('This file is only on the computer.');
    const file = new File(Paths.cache, artifact.name);
    if (file.exists) file.delete();
    file.create();
    file.write(content);
    await Sharing.shareAsync(file.uri);
  } catch (error) {
    Alert.alert("Couldn't open the file", error instanceof Error ? error.message : 'Try again.');
  }
}

/** Notes and scripts as chips (two to a row), and screenshots as a stack of cards. */
export function ArtifactsRow({ chips, images, engine, jobId }: { chips: Artifact[]; images: TurnFile[]; engine: string | null; jobId: string }) {
  return (
    <View style={{ gap: 14 }}>
      {chips.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {chips.map((chip) => (
            <View key={chip.path} style={{ flexBasis: '47%', flexGrow: 1 }}>
              <FileChip fill name={chip.name} meta={chip.meta} kind={chip.kind} onPress={chip.open === 'none' ? undefined : () => void openArtifact(jobId, chip)} />
            </View>
          ))}
        </View>
      ) : null}
      {images.length ? <ImageStack count={images.length} caption={`${imagesCaption(images)} · ${engineLabel(engine)} · on the computer`} /> : null}
    </View>
  );
}

const STACK = [
  { rotate: '-9deg', left: 2, top: 10, tint: colors.stackBlue },
  { rotate: '0deg', left: 32, top: 4, tint: colors.stackPurple },
  { rotate: '9deg', left: 62, top: 10, tint: colors.stackGreen },
] as const;

/**
 * "4 images · Screenshots · Codex". The images stay on the computer (the
 * server keeps no copy of a binary file), so the stack is drawn, not loaded.
 */
function ImageStack({ count, caption }: { count: number; caption: string }) {
  const noun = count === 1 ? 'image' : 'images';
  return (
    <View accessible accessibilityLabel={`${count} ${noun}, ${caption}. On the computer`} style={{ height: 170, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ width: 200, height: 170, marginLeft: 12 }}>
        {STACK.slice(0, Math.min(3, count)).map((card, index) => (
          <View
            key={card.rotate}
            style={{
              position: 'absolute',
              left: card.left,
              top: card.top,
              zIndex: index,
              width: 118,
              height: 150,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.glassLine,
              backgroundColor: card.tint,
              transform: [{ rotate: card.rotate }],
              padding: 12,
              gap: 7,
              boxShadow: `0 12px 26px ${colors.shadow}`,
            }}>
            <View style={{ height: 7, width: '55%', borderRadius: radius.capsule, backgroundColor: colors.glassLine }} />
            <View style={{ height: 7, width: '80%', borderRadius: radius.capsule, backgroundColor: colors.glassLine }} />
            <View style={{ height: 34, borderRadius: radius.link, backgroundColor: colors.glass, marginVertical: 1 }} />
            <View style={{ height: 7, width: '65%', borderRadius: radius.capsule, backgroundColor: colors.glassLine }} />
          </View>
        ))}
      </View>
      <View style={{ gap: 2 }}>
        <AppText variant="chipTitle" style={{ color: colors.tx2 }}>{`${count} ${noun}`}</AppText>
        <AppText variant="caption">{caption}</AppText>
      </View>
    </View>
  );
}

/**
 * "Changes 5 · +312 −48 · review only" and View PR. The card opens Changes
 * review; View PR sits beside the card's button, not inside it, so screen
 * readers reach both.
 */
export function ChangesCard({ count, added, removed, prUrl, onOpen }: { count: number; added: number; removed: number; prUrl: string | null; onOpen: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 16, borderRadius: radius.xl, backgroundColor: colors.stepsBg, borderWidth: 1, borderColor: colors.line, borderCurve: 'continuous' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Changes, ${count} files, ${added} lines added, ${removed} removed. Review only. Open Changes`}
        onPress={onOpen}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingLeft: 16 }}>
        <View style={{ width: 36, height: 36, borderRadius: radius.iconBox, backgroundColor: colors.s2, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="pullRequest" size={17} color={colors.tx2} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="field" style={{ fontWeight: '600' }}>
            Changes <AppText variant="field" style={{ fontWeight: '600', color: colors.mu }}>{count}</AppText>
          </AppText>
          <AppText variant="meta" numberOfLines={1}>
            <AppText variant="meta" style={{ color: colors.green }}>{`+${added}`}</AppText> <AppText variant="meta" style={{ color: colors.red }}>{`−${removed}`}</AppText> · review only
          </AppText>
        </View>
        {prUrl ? null : <Icon name="chevronRight" size={14} color={colors.mu2} />}
      </Pressable>
      {prUrl ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="View pull request"
          onPress={() => void WebBrowser.openBrowserAsync(prUrl)}
          hitSlop={8}
          style={{ height: 32, paddingHorizontal: 14, borderRadius: radius.capsule, backgroundColor: colors.buttonLight, alignItems: 'center', justifyContent: 'center' }}>
          <AppText variant="buttonSmall" style={{ color: colors.buttonLightText }}>
            View PR
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

export function CiLine({ text }: { text: string }) {
  return (
    <AppText variant="caption" style={{ textAlign: 'center', color: colors.mu2, paddingVertical: space.xs }}>
      {text}
    </AppText>
  );
}

/**
 * An ask in the thread: the Allow card for a command, or a question with its
 * options. A typed reply opens the ask in Needs me.
 */
export type AskAnswer = { decision: 'allow' | 'deny'; scope?: 'once' | 'session'; reason?: string; confirmed?: boolean };

export function AskCard({ view, agent, onAnswer }: { view: AskView; agent: string; onAnswer: (input: AskAnswer) => void }) {
  if (view.approveOn) {
    // The computer answers this kind only on itself: say where, offer nothing that would be refused.
    return (
      <View style={{ padding: 16, gap: 10, borderRadius: radius.ask, backgroundColor: colors.stepsBg, borderWidth: 1, borderColor: colors.amberLine, borderCurve: 'continuous' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="computer" size={16} color={colors.amber} />
          <AppText variant="callout" style={{ flex: 1, color: colors.tx, fontWeight: '600' }}>{`${agent} needs you on ${view.approveOn}`}</AppText>
        </View>
        <AppText variant="code" selectable>
          {view.kind === 'permission' ? view.command : view.question}
        </AppText>
        <AppText variant="meta">{`Approve this on ${view.approveOn}. It does not take this answer from a phone.`}</AppText>
      </View>
    );
  }
  if (view.kind === 'permission') {
    const allow = (scope: 'once' | 'session') => {
      if (!view.confirm) {
        onAnswer({ decision: 'allow', scope });
        return;
      }
      Alert.alert('Allow this?', `${view.command}\n\nThis needs a second look before it runs.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Allow', onPress: () => onAnswer({ decision: 'allow', scope, confirmed: true }) },
      ]);
    };
    return (
      <AllowCard
        title={`Allow ${agent} to run a command?`}
        command={view.command}
        cwd={view.cwd ? `in ${view.cwd}` : undefined}
        onAllow={() => allow('once')}
        onDeny={() => onAnswer({ decision: 'deny' })}
        onAllowSession={() => allow('session')}
      />
    );
  }
  return (
    <View style={{ padding: 16, gap: 12, borderRadius: radius.ask, backgroundColor: colors.stepsBg, borderWidth: 1, borderColor: colors.amberLine, boxShadow: `0 0 0 4px ${colors.amberGlow}`, borderCurve: 'continuous' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="help" size={16} color={colors.amber} />
        <AppText variant="callout" style={{ flex: 1, color: colors.tx, fontWeight: '600' }}>{`${agent} asks`}</AppText>
      </View>
      <AppText variant="body" selectable>
        {view.question}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {view.options.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityLabel={`Answer ${option}`}
            onPress={() => onAnswer({ decision: 'allow', reason: option })}
            style={{ height: 40, paddingHorizontal: 16, borderRadius: radius.capsule, backgroundColor: colors.s2, alignItems: 'center', justifyContent: 'center' }}>
            <AppText variant="callout" style={{ color: colors.tx, fontWeight: '600' }}>
              {option}
            </AppText>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reply in Needs me"
          onPress={() => router.push({ pathname: '/needs-me/[id]', params: { id: view.ask.id } })}
          style={{ height: 40, paddingHorizontal: 16, borderRadius: radius.capsule, backgroundColor: colors.buttonLight, alignItems: 'center', justifyContent: 'center' }}>
          <AppText variant="callout" style={{ color: colors.buttonLightText, fontWeight: '600' }}>
            Reply
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}
