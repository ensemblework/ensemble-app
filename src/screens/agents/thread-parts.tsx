import * as WebBrowser from 'expo-web-browser';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { turnFileText, type TurnFile } from '@/api/hub/threads';
import { AllowCard } from '@/components/allow-card';
import { AgentBubble } from '@/components/chat-bubble';
import { AppText } from '@/components/app-text';
import { FileChip } from '@/components/file-chip';
import { Icon } from '@/components/icon';
import { MarkdownView } from '@/components/markdown-view';
import { StepsSummary } from '@/components/steps-summary';
import { colors, radius, space } from '@/theme';

import { engineLabel } from './agent-mark';
import { imagesCaption, type Artifact, type AskView, type TurnSteps } from './thread-model';

/** Your message, on the right in grey. A message still on its way is dimmed. */
export function MyMessage({ text, pending }: { text: string; pending: boolean }) {
  return (
    <View style={{ opacity: pending ? 0.6 : 1 }} accessibilityLabel={pending ? `You, sending: ${text}` : `You: ${text}`}>
      <AgentBubble mine>{text}</AgentBubble>
    </View>
  );
}

/** "Thought 4s ›": opens what the agent thought. */
export function ThoughtRow({ seconds, text }: { seconds: number; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.sm, paddingLeft: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Thought for ${seconds} seconds. ${open ? 'Hide' : 'Show'} thinking`}
        onPress={() => setOpen((value) => !value)}
        disabled={!text}
        hitSlop={8}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' }}>
        <AppText variant="meta">{`Thought ${seconds}s`}</AppText>
        {text ? <Icon name={open ? 'chevronDown' : 'chevronRight'} size={11} color={colors.mu} /> : null}
      </Pressable>
      {open ? (
        <AppText variant="callout" selectable style={{ color: colors.mu, borderLeftWidth: 2, borderLeftColor: colors.line, paddingLeft: space.md }}>
          {text}
        </AppText>
      ) : null}
    </View>
  );
}

/** "6 steps · Read 5 files · Searched 2", the step still running, and every step when opened. */
export function StepsCard({ steps }: { steps: TurnSteps }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${steps.count} steps. ${steps.detail}${steps.current ? `. Now: ${steps.current}` : ''}. ${open ? 'Hide' : 'Show'} steps`}
        onPress={() => setOpen((value) => !value)}>
        <StepsSummary count={steps.count} detail={steps.detail} current={steps.current ?? undefined} />
      </Pressable>
      {open ? (
        <View style={{ backgroundColor: colors.stepsBg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, paddingVertical: space.xs, borderCurve: 'continuous' }}>
          {steps.lines.map((line) => (
            <View key={line.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 14, paddingVertical: 6 }}>
              <Icon name={line.ok === false ? 'failed' : line.ok === null ? 'circle' : 'check'} size={13} color={line.ok === false ? colors.red : line.ok === null ? colors.blue : colors.mu} />
              <AppText variant="caption" numberOfLines={1} style={{ flex: 1, color: colors.tx2 }}>
                {line.text}
              </AppText>
            </View>
          ))}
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

/** The agent's answer, rendered as Markdown. View only. */
export function ReplyBubble({ text, streaming }: { text: string; streaming: boolean }) {
  return (
    <AgentBubble>
      <View accessibilityLiveRegion={streaming ? 'polite' : 'none'}>
        <MarkdownView source={text} onLink={(href) => void WebBrowser.openBrowserAsync(href)} />
        {streaming ? <Caret /> : null}
      </View>
    </AgentBubble>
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
      {images.length ? <ImageStack count={images.length} caption={`${imagesCaption(images)} · ${engineLabel(engine)}`} /> : null}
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
