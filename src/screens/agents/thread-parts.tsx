import * as WebBrowser from 'expo-web-browser';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Alert, Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { turnFileText, type ChangedFile, type TurnFile } from '@/api/hub/threads';
import { AllowCard } from '@/components/allow-card';
import { AgentBubble } from '@/components/chat-bubble';
import { CopyButton } from '@/components/copy-button';
import { AppText } from '@/components/app-text';
import { FileChip } from '@/components/file-chip';
import { Icon } from '@/components/icon';
import { MarkdownView } from '@/components/markdown-view';
import { useDrafts } from '@/screens/needs-me/drafts';
import { colors, radius, space, type } from '@/theme';
import { haptics } from '@/utils/haptics';

import { engineLabel } from './agent-mark';
import { changesWords, imagesCaption, type Artifact, type AskView } from './thread-model';

/** A web link in the in-app browser; mail and phone links in their own apps. */
function openLink(href: string) {
  if (/^https?:/i.test(href)) void WebBrowser.openBrowserAsync(href);
  else void Linking.openURL(href).catch(() => undefined);
}

/** Your message, on the right in grey. A message still on its way is dimmed. */
export function MyMessage({ text, pending }: { text: string; pending: boolean }) {
  return (
    <View style={{ opacity: pending ? 0.6 : 1 }} accessibilityLabel={pending ? `You, sending: ${text}` : `You: ${text}`}>
      <AgentBubble mine>{text}</AgentBubble>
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
 * The agent's words on the whole canvas, as the Claude and Codex iPhone
 * apps draw them: no bubble, Markdown with tables, code, images and Ensemble
 * pages as cards. View only; Copy under the end of a finished answer.
 */
export function AgentReply({ text, streaming, last }: { text: string; streaming: boolean; last: boolean }) {
  return (
    <View accessibilityLiveRegion={streaming ? 'polite' : 'none'} style={{ gap: space.sm }}>
      <MarkdownView source={text} variant="reply" streaming={streaming} onLink={openLink} />
      {streaming ? <Caret /> : null}
      {last ? (
        <View style={{ flexDirection: 'row', marginLeft: -4 }}>
          <CopyButton text={text} label="Copy the reply" showWord />
        </View>
      ) : null}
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
 * What a turn changed, as one row: "Changed 5 files +312 −48 ›" opens the
 * files in the trace sheet (view only: the diff is on the computer and the
 * web). View PR sits beside the row's button, not inside it.
 */
export function ChangesRow({ files, added, removed, prUrl, onOpen }: { files: readonly ChangedFile[]; added: number; removed: number; prUrl: string | null; onOpen: () => void }) {
  const words = changesWords(files);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${words.text}, ${added} lines added, ${removed} removed`}
        accessibilityHint="Shows the files"
        onPress={() => {
          haptics.tap();
          onOpen();
        }}
        hitSlop={6}
        style={({ pressed }) => ({ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34, opacity: pressed ? 0.55 : 1 })}>
        <View style={{ width: 18, alignItems: 'center' }}>
          <Icon name="pencil" size={16} color={colors.mu} />
        </View>
        <AppText variant="stepRow" numberOfLines={1} style={{ flexShrink: 1 }}>
          {words.text}
        </AppText>
        <AppText variant="stepRow" style={{ color: colors.green }}>{`+${added}`}</AppText>
        <AppText variant="stepRow" style={{ color: colors.red }}>{`−${removed}`}</AppText>
        <Icon name="chevronRight" size={12} color={colors.mu} />
      </Pressable>
      {prUrl ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="View pull request"
          onPress={() => {
            haptics.tap();
            void WebBrowser.openBrowserAsync(prUrl);
          }}
          hitSlop={8}
          style={{ height: 30, paddingHorizontal: 13, borderRadius: radius.capsule, backgroundColor: colors.s2, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="pullRequest" size={13} color={colors.tx2} />
          <AppText variant="buttonSmall" style={{ color: colors.tx2 }}>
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
 * An ask in the thread, answered here: the Allow card for a command, or a
 * question with its options and, when the agent takes one, a typed answer.
 * It is in Needs me at once; while the thread is in front, its urgent alert waits a minute.
 */
export type AskAnswer = { decision: 'allow' | 'deny'; scope?: 'once' | 'session'; reason?: string; confirmed?: boolean };

export function AskCard({ view, agent, onAnswer }: { view: AskView; agent: string; onAnswer: (input: AskAnswer) => void }) {
  if (view.approveOn) {
    // The computer answers this kind only on itself: say where, offer nothing that would be refused.
    return (
      <View style={{ padding: 16, gap: 10, borderRadius: radius.lg, backgroundColor: colors.s1, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, borderCurve: 'continuous' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="ask" size={16} color={colors.mu} />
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
    <View style={{ padding: 16, gap: 12, borderRadius: radius.lg, backgroundColor: colors.s1, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, borderCurve: 'continuous' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="ask" size={16} color={colors.mu} />
        <AppText variant="callout" style={{ flex: 1, color: colors.tx, fontWeight: '600' }}>{`${agent} asks`}</AppText>
      </View>
      <AppText variant="body" selectable>
        {view.question}
      </AppText>
      {view.options.length ? (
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
      </View>
      ) : null}
      {view.typed ? (
        // Keyed by the question: what was typed for one never shows under the next.
        <TypedAnswer key={view.ask.id} id={view.ask.id} placeholder={view.options.length ? 'Or type your answer' : 'Type your answer'} onSend={(text) => onAnswer({ decision: 'allow', reason: text })} />
      ) : !view.options.length ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Continue: ${view.question}`}
          onPress={() => onAnswer({ decision: 'allow' })}
          style={{ alignSelf: 'flex-start', height: 40, paddingHorizontal: 16, borderRadius: radius.capsule, backgroundColor: colors.buttonLight, alignItems: 'center', justifyContent: 'center' }}>
          <AppText variant="callout" style={{ color: colors.buttonLightText, fontWeight: '600' }}>
            Continue
          </AppText>
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" onPress={() => onAnswer({ decision: 'deny' })} hitSlop={8} style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }}>
        <AppText variant="meta" style={{ color: colors.tx2 }}>
          Skip, let the agent decide
        </AppText>
      </Pressable>
    </View>
  );
}

/**
 * A typed answer to the agent's question, with the orange send button. What
 * is typed is kept by the question's id (Needs me's drafts, so the same
 * question there shows it too), and cleared only once the answer went
 * through (`ThreadScreen`'s `onAnswer`): a failed answer brings the card
 * back with the words still in it.
 */
function TypedAnswer({ id, placeholder, onSend }: { id: string; placeholder: string; onSend: (text: string) => void }) {
  const text = useDrafts((s) => s.replies[id] ?? '');
  const setReply = useDrafts((s) => s.setReply);
  const answer = text.trim();
  const send = () => {
    if (answer) onSend(answer);
  };
  return (
    <View
      style={{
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
      <TextInput
        value={text}
        onChangeText={(next) => setReply(id, next)}
        placeholder={placeholder}
        placeholderTextColor={colors.mu2}
        accessibilityLabel="Your answer"
        returnKeyType="send"
        onSubmitEditing={send}
        maxLength={500}
        style={{ flex: 1, fontSize: type.callout.fontSize, color: colors.tx, paddingVertical: 0 }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Send the answer"
        accessibilityState={{ disabled: !answer }}
        disabled={!answer}
        onPress={send}
        hitSlop={6}
        style={({ pressed }) => ({ width: 34, height: 34, borderRadius: radius.capsule, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', opacity: !answer ? 0.5 : pressed ? 0.75 : 1 })}>
        <Icon name="send" size={17} color={colors.bg} />
      </Pressable>
    </View>
  );
}
