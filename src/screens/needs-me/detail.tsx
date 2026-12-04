import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Decision } from '@/api/hub/decisions';
import { positionOf } from '@/api/hub/decisions-list';
import { decisionView, timeLeft } from '@/api/hub/decisions-view';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { EmptyState } from '@/components/empty-state';
import { GlassButton } from '@/components/glass-button';
import { GlassSurface } from '@/components/glass-surface';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { colors, fonts, radius, space } from '@/theme';
import { relativeTime } from '@/utils/relative-time';

import { AgentMark, ApprovalButtons, CommandWell, ReplyBox, metaLine } from './cards';
import { useDrafts } from './drafts';
import { useAnswer, type Answer } from './use-answer';
import { useNeedsMe } from './use-needs-me';

/**
 * Needs me detail (design/03-needs-me/02-needs-me-detail.png, v3-n2-needs-me-detail.html):
 * the full command and labelled details, then Deny / Allow and "Allow for this
 * session" at the bottom. A question shows its options and the reply box. The
 * screen stays while the answer is sent and goes back once it went through;
 * a failure keeps it here with the reason.
 */
export function NeedsMeDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { list, decisions, ready } = useNeedsMe('all');
  const { answer } = useAnswer();
  const insets = useSafeAreaInsets();
  const live = decisions.find((row) => row.id === id && row.canAnswer !== false);
  // The list drops the request the moment it is answered: keep drawing it while the answer is sent.
  const [last, setLast] = useState<Decision | undefined>(live);
  if (live && live !== last) setLast(live);
  const [sending, setSending] = useState(false);
  const shown = live ?? (sending ? last : undefined);
  const view = shown ? decisionView(shown) : null;
  const position = positionOf(list, id);

  function send(input: Answer) {
    if (!view || sending) return;
    setSending(true);
    answer(view, input, (ok) => {
      setSending(false);
      if (ok) router.back();
    });
  }

  const header = (
    <Stack.Screen
      options={{
        headerLeft: () => <GlassButton icon="back" label="Back" onPress={() => router.back()} />,
        headerTitle: () => (view ? <NeedsYouCapsule position={position} /> : null),
        headerTitleAlign: 'center',
      }}
    />
  );

  if (!view) {
    return (
      <>
        {header}
        <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', paddingBottom: 80 }}>
          {!ready ? (
            <View accessibilityLabel="Loading" style={{ paddingHorizontal: space.screen, gap: space.lg }}>
              <LoadingSkeleton height={56} width={56} radius={28} />
              <LoadingSkeleton height={80} radius={radius.lg} />
              <LoadingSkeleton height={200} radius={radius.xl} />
            </View>
          ) : (
            <EmptyState title="Already answered" body="This request was answered or has closed. Nothing else is needed here." actionLabel="Back to Needs me" onAction={() => router.back()} />
          )}
        </View>
      </>
    );
  }

  const left = timeLeft(view.expiresAt);
  const approval = view.kind === 'approval';
  const details = [
    { label: 'Tool', value: view.tool },
    { label: 'Agent', value: view.agentName },
    view.path || view.folder ? { label: 'Folder', value: view.path ?? view.folder!, mono: true } : null,
    view.computer ? { label: 'Computer', value: view.computer } : null,
    left ? { label: 'Time left', value: left } : null,
    ...view.fields.map((field) => ({ label: field.label, value: field.value, mono: field.label === 'File' })),
  ].filter((row): row is { label: string; value: string; mono?: boolean } => row !== null);

  return (
    <>
      {header}
      {process.env.EXPO_OS === 'ios' && (view.command || view.threadId) ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="More">
            {view.command ? <Stack.Toolbar.MenuAction onPress={() => void Clipboard.setStringAsync(view.command ?? '')}>Copy command</Stack.Toolbar.MenuAction> : null}
            {view.threadId ? <Stack.Toolbar.MenuAction onPress={() => openThread(router, view.threadId!)}>Open thread</Stack.Toolbar.MenuAction> : null}
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      ) : null}
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <KeyboardAwareScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: space.screen, paddingTop: space.sm, paddingBottom: approval ? 200 : 60 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            {view.agent ? <Avatar kind="agent" agent={view.agent} size={56} status="needs-you" /> : <AgentMark agent={null} size={56} />}
            <View style={{ flex: 1 }}>
              <AppText accessibilityRole="header" style={{ fontSize: 22, fontWeight: '700', letterSpacing: -0.4, lineHeight: 26, color: colors.tx }}>
                {view.ask}
              </AppText>
              <AppText style={{ fontSize: 14, color: colors.mu, marginTop: 3 }}>{metaLine([view.headline, agoLabel(view.requestedAt)])}</AppText>
            </View>
          </View>

          {view.command ? (
            <>
              <Label>Command</Label>
              <View style={{ padding: 14, borderRadius: 20, backgroundColor: colors.stepsBg, borderWidth: 1, borderColor: colors.line, borderCurve: 'continuous' }}>
                <CommandWell command={view.command} style={{ marginTop: 0, backgroundColor: colors.codeWell }} />
              </View>
            </>
          ) : null}

          {view.kind === 'reply' ? (
            <>
              <Label>{view.options.length ? 'Reply' : 'Your answer'}</Label>
              <ReplyBox view={view} onAnswer={send} />
            </>
          ) : null}

          <Label>Details</Label>
          <View style={{ paddingHorizontal: space.lg, paddingVertical: space.xxs, borderRadius: radius.xl, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line, borderCurve: 'continuous' }}>
            {details.map((row, index) => (
              <View
                key={`${row.label}-${index}`}
                accessible
                accessibilityLabel={`${row.label}: ${row.value}`}
                style={{ flexDirection: 'row', alignItems: 'center', minHeight: 46, paddingVertical: 10, gap: 10, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line }}>
                <AppText style={{ width: 96, fontSize: 14.5, color: colors.mu }}>{row.label}</AppText>
                <AppText selectable style={{ flex: 1, minWidth: 0, color: colors.tx, ...(row.mono ? { fontFamily: fonts.mono, fontSize: 13 } : { fontSize: 14.5 }) }}>
                  {row.value}
                </AppText>
              </View>
            ))}
          </View>

          {view.threadId ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => openThread(router, view.threadId!)}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 18, minHeight: 44 }}>
              <AppText style={{ fontSize: 14, fontWeight: '500', color: colors.tx2 }}>Open thread</AppText>
              <Icon name="chevronRight" size={13} color={colors.tx2} />
            </Pressable>
          ) : null}
          {view.kind === 'reply' ? <DetailError id={view.id} /> : null}
        </KeyboardAwareScrollView>

        {approval ? (
          <View style={{ position: 'absolute', left: space.screen, right: space.screen, bottom: Math.max(insets.bottom, 12) + 12, opacity: sending ? 0.6 : 1 }} pointerEvents={sending ? 'none' : 'auto'}>
            <ApprovalButtons view={view} onAnswer={send} size="lg" />
            <DetailError id={view.id} />
          </View>
        ) : null}
      </View>
    </>
  );
}

function openThread(router: ReturnType<typeof useRouter>, threadId: string) {
  router.navigate({ pathname: '/agents/[threadId]', params: { threadId } });
}

function Label({ children }: { children: string }) {
  return <AppText style={{ fontSize: 13, fontWeight: '500', color: colors.mu, marginTop: 26, marginBottom: space.sm, marginHorizontal: 2 }}>{children}</AppText>;
}

function DetailError({ id }: { id: string }) {
  const error = useDrafts((s) => s.errors[id]);
  if (!error) return null;
  return (
    <AppText variant="caption" accessibilityLiveRegion="polite" style={{ color: colors.red, marginTop: space.sm, textAlign: 'center' }}>
      {error}
    </AppText>
  );
}

/** "● Needs you · 1 of 3" in the header. Amber: Needs you. */
function NeedsYouCapsule({ position }: { position: { index: number; total: number } | null }) {
  const label = position ? `Needs you · ${position.index} of ${position.total}` : 'Needs you';
  return (
    <GlassSurface fill="glass" style={{ height: 44, borderRadius: radius.xl, paddingLeft: 14, paddingRight: 16 }}>
      <View accessible accessibilityRole="header" accessibilityLabel={label} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.amber }} />
        <AppText variant="capsuleTitle" numberOfLines={1}>
          {label}
        </AppText>
      </View>
    </GlassSurface>
  );
}

/** "2m ago", "just now", or the date for older ones. */
function agoLabel(iso: string): string {
  const short = relativeTime(iso);
  if (short === 'now') return 'just now';
  return /^\d+[mhd]$/.test(short) ? `${short} ago` : short;
}
