import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Decision } from '@/api/hub/decisions';
import { positionOf } from '@/api/hub/decisions-list';
import { useThreadExists } from '@/api/hub/decisions-thread';
import { decisionView, timeLeft } from '@/api/hub/decisions-view';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { GlassSurface } from '@/components/glass-surface';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { pressFeedback } from '@/components/press-feedback';
import { readableContent } from '@/components/readable-column';
import { openInTab } from '@/components/split-view';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';
import { goBackOr } from '@/utils/go-back';
import { relativeTime } from '@/utils/relative-time';

import { AgentMark, ApprovalButtons, CommandWell, ErrorText, NodeMark, ReplyBox, metaLine } from './cards';
import { useDrafts } from './drafts';
import { openNodeChat } from './open-chat';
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
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { list, decisions, ready, decisionsFailed, refresh } = useNeedsMe('all');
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
  const thread = useThreadExists(view?.threadId ?? null);
  const threadId = thread.data ? (view?.threadId ?? null) : null;

  function send(input: Answer) {
    if (!view || sending) return;
    setSending(true);
    answer(view, input, (ok) => {
      // Stay "sending" while the screen leaves, so it never flashes "Already answered".
      if (!ok) setSending(false);
      // Only if the person is still here: they may have gone back or opened the thread meanwhile.
      else if (navigation.isFocused()) goBackOr('/needs-me');
    });
  }

  const header = (
    <Stack.Screen
      options={{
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
          {decisionsFailed ? (
            <ErrorState title="Couldn't load this request" onRetry={() => void refresh()} />
          ) : !ready ? (
            <View accessibilityLabel="Loading" style={{ paddingHorizontal: space.screen, gap: space.lg }}>
              <LoadingSkeleton height={56} width={56} radius={radius.capsule} />
              <LoadingSkeleton height={80} radius={radius.lg} />
              <LoadingSkeleton height={200} radius={radius.xl} />
            </View>
          ) : (
            <EmptyState title="Already answered" body="This request was answered or has closed. Nothing else is needed here." actionLabel="Back to Needs me" onAction={() => router.dismissTo('/needs-me')} />
          )}
        </View>
      </>
    );
  }

  const left = timeLeft(view.expiresAt);
  const approval = view.kind === 'approval';
  const node = view.node;
  const details = [
    { label: 'Tool', value: view.tool },
    node ? { label: 'Node', value: `${node.name} (@${node.slug})` } : null,
    node && view.agentName !== `@${node.slug}` ? { label: 'Agent', value: view.agentName } : node ? null : { label: 'Agent', value: view.agentName },
    node?.room && node.room !== node.name ? { label: 'Chat', value: node.room } : null,
    view.path || view.folder ? { label: 'Folder', value: view.path ?? view.folder!, mono: true } : null,
    view.computer ? { label: 'Computer', value: view.computer } : null,
    left ? { label: 'Time left', value: left } : null,
    ...view.fields.map((field) => ({ label: field.label, value: field.value, mono: field.label === 'File' })),
  ].filter((row): row is { label: string; value: string; mono?: boolean } => row !== null);

  return (
    <>
      {header}
      {process.env.EXPO_OS === 'ios' && (view.command || threadId || node) ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="More">
            {view.command ? <Stack.Toolbar.MenuAction onPress={() => void Clipboard.setStringAsync(view.command ?? '')}>Copy command</Stack.Toolbar.MenuAction> : null}
            {threadId ? <Stack.Toolbar.MenuAction onPress={() => openThread(router, threadId)}>Open thread</Stack.Toolbar.MenuAction> : null}
            {node ? <Stack.Toolbar.MenuAction onPress={() => openNodeChat(router, node.roomId, node.cardId)}>Open chat</Stack.Toolbar.MenuAction> : null}
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      ) : null}
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <KeyboardAwareScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[readableContent, { paddingHorizontal: space.screen, paddingTop: space.sm, paddingBottom: approval ? (view.computerAsk ? 240 : 200) : 60 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            {view.agent ? <Avatar kind="agent" agent={view.agent} size={56} status="needs-you" /> : node ? <NodeMark slug={node.slug} size={56} /> : <AgentMark agent={null} size={56} />}
            <View style={{ flex: 1 }}>
              <AppText variant="askTitle" accessibilityRole="header">
                {view.ask}
              </AppText>
              <AppText variant="rowPreview" style={{ marginTop: 3 }}>
                {metaLine([view.headline, agoLabel(view.requestedAt)])}
              </AppText>
            </View>
          </View>

          {view.computerAsk?.call ? (
            <>
              <Label>What it tried</Label>
              <View style={{ padding: 14, borderRadius: radius.pin, backgroundColor: colors.stepsBg, borderWidth: 1, borderColor: colors.line, borderCurve: 'continuous' }}>
                <CommandWell command={view.computerAsk.call} plain style={{ marginTop: 0, backgroundColor: colors.codeWell }} />
              </View>
            </>
          ) : null}

          {view.command ? (
            <>
              <Label>Command</Label>
              <View style={{ padding: 14, borderRadius: radius.pin, backgroundColor: colors.stepsBg, borderWidth: 1, borderColor: colors.line, borderCurve: 'continuous' }}>
                <CommandWell command={view.command} style={{ marginTop: 0, backgroundColor: colors.codeWell }} />
              </View>
            </>
          ) : null}

          {view.kind === 'reply' ? (
            <>
              <Label>{view.options.length ? 'Reply' : 'Your answer'}</Label>
              <ReplyBox view={view} onAnswer={send} />
              {view.yesNo ? null : (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => send({ decision: 'deny', scope: 'once' })}
                  style={(state) => [{ alignItems: 'center', justifyContent: 'center', minHeight: 44, marginTop: space.sm }, pressFeedback(state)]}>
                  <AppText variant="meta">Skip, let the agent decide</AppText>
                </Pressable>
              )}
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
                <AppText variant="property" style={{ width: 96, color: colors.mu }}>
                  {row.label}
                </AppText>
                <AppText variant={row.mono ? 'mono' : 'property'} selectable style={{ flex: 1, minWidth: 0 }}>
                  {row.value}
                </AppText>
              </View>
            ))}
          </View>

          {node ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`Open the chat with ${node.name}`}
              onPress={() => {
                haptics.tap();
                openNodeChat(router, node.roomId, node.cardId);
              }}
              style={(state) => [{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 18, minHeight: 44 }, pressFeedback(state)]}>
              <AppText variant="rowPreview" style={{ fontWeight: '500', color: colors.tx2 }}>
                Open chat
              </AppText>
              <Icon name="chevronRight" size={13} color={colors.tx2} />
            </Pressable>
          ) : null}
          {threadId && !node ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => {
                haptics.tap();
                openThread(router, threadId);
              }}
              style={(state) => [{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 18, minHeight: 44 }, pressFeedback(state)]}>
              <AppText variant="rowPreview" style={{ fontWeight: '500', color: colors.tx2 }}>
                Open thread
              </AppText>
              <Icon name="chevronRight" size={13} color={colors.tx2} />
            </Pressable>
          ) : null}
          {view.kind === 'reply' ? <DetailError id={view.id} /> : null}
        </KeyboardAwareScrollView>

        {approval ? (
          // A solid strip behind the buttons, so the details never scroll visibly under them.
          <View
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              paddingHorizontal: space.screen,
              paddingTop: space.md,
              paddingBottom: Math.max(insets.bottom, 12) + 12,
              backgroundColor: colors.bg,
            }}>
            <View style={{ opacity: sending ? 0.6 : 1 }} pointerEvents={sending ? 'none' : 'auto'}>
              <ApprovalButtons view={view} onAnswer={send} size="lg" />
              <DetailError id={view.id} />
            </View>
          </View>
        ) : null}
      </View>
    </>
  );
}

/**
 * Leave Needs me and open the thread in the Agents tab. Needs me sits over the
 * tabs in the root stack, so `navigate` would push a second copy of the tabs over
 * it; `dismissTo` goes back to the tabs first. The anchor keeps Agents home under
 * the thread when the Agents tab has not been opened yet.
 */
function openThread(router: ReturnType<typeof useRouter>, threadId: string) {
  const href = { pathname: '/agents/[threadId]', params: { threadId } } as const;
  openInTab(href, () => router.dismissTo(href, { withAnchor: true }));
}

function Label({ children }: { children: string }) {
  return (
    <AppText variant="meta" style={{ fontWeight: '500', marginTop: 26, marginBottom: space.sm, marginHorizontal: 2 }}>
      {children}
    </AppText>
  );
}

function DetailError({ id }: { id: string }) {
  const error = useDrafts((s) => s.errors[id]);
  return <ErrorText error={error} center />;
}

/** "● Needs you · 1 of 3" in the header. Amber: Needs you. */
function NeedsYouCapsule({ position }: { position: { index: number; total: number } | null }) {
  const label = position ? `Needs you · ${position.index} of ${position.total}` : 'Needs you';
  return (
    <GlassSurface fill="glass" style={{ height: 44, borderRadius: radius.xl, paddingLeft: 14, paddingRight: 16 }}>
      <View accessible accessibilityRole="header" accessibilityLabel={label} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <View style={{ width: 7, height: 7, borderRadius: radius.capsule, backgroundColor: colors.amber }} />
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
