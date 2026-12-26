import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { useThreads, type ThreadSummary } from '@/api/hub/threads';
import { AppText } from '@/components/app-text';
import { useOpenDetail } from '@/components/split-view';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { AgentMark } from './agent-mark';
import { useFreshThreads, useIsFresh } from './fresh-threads';
import { Arrival, LiveDot } from './live-motion';
import { formatElapsed } from './elapsed';
import { rowStatus, statusWords } from './thread-model';

/**
 * What a thread is doing right now, above its composer: one chip that says the
 * agent is working (and for how long) or waiting on you, then a chip for each
 * agent this thread started. A new one slides in with a soft glow, and a tap
 * opens it. Quiet when there is nothing live and nothing started.
 */
export function ThreadActivity({
  threadId,
  agent,
  live,
  asking,
  startedAt,
  hideChildren = false,
}: {
  threadId: string;
  agent: string;
  live: boolean;
  asking: boolean;
  startedAt: string | null | undefined;
  /** A team's lead: its roles' threads are in the team strip, so no chip of their own here. */
  hideChildren?: boolean;
}) {
  const threads = useThreads();
  const noteFresh = useFreshThreads((state) => state.note);
  useEffect(() => {
    if (threads.data) noteFresh(threads.data.map((thread) => thread.id));
  }, [threads.data, noteFresh]);
  const children = useMemo(() => (hideChildren ? [] : (threads.data ?? []).filter((thread) => thread.parentId === threadId)), [threads.data, threadId, hideChildren]);
  const state = asking ? 'asking' : live ? 'live' : null;
  if (!state && !children.length) return null;
  return (
    <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(160)} layout={LinearTransition.duration(220)}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.xs, paddingHorizontal: space.xxs }}>
        {state ? <StateChip state={state} agent={agent} startedAt={startedAt} /> : null}
        {children.map((child) => (
          <ChildChip key={child.id} thread={child} />
        ))}
      </ScrollView>
    </Animated.View>
  );
}

/** "Claude is working · 1:24", ticking each second, or "Waiting on you" in amber. */
function StateChip({ state, agent, startedAt }: { state: 'live' | 'asking'; agent: string; startedAt: string | null | undefined }) {
  const elapsed = useElapsed(state === 'live' ? startedAt : null);
  const asking = state === 'asking';
  const tone = asking ? colors.amber : colors.blue;
  const words = asking ? `${agent} is waiting on you` : elapsed ? `${agent} is working · ${elapsed}` : `${agent} is working`;
  return (
    <View
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      style={[chip, { backgroundColor: asking ? colors.amberGlow : colors.liveChip, borderColor: asking ? colors.amberLine : colors.liveChipLine }]}>
      <LiveDot color={tone} />
      <AppText variant="caption" color="tx" numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>
        {words}
      </AppText>
    </View>
  );
}

/** One agent this thread started: its mark with a live ring, its title and where it stands. */
function ChildChip({ thread }: { thread: ThreadSummary }) {
  const open = useOpenDetail();
  const fresh = useIsFresh(thread.id);
  const status = rowStatus(thread.last?.status);
  return (
    <Arrival fresh={fresh} style={{ borderRadius: radius.capsule }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${thread.title}, ${statusWords(thread.last?.status)}. Opens the thread.`}
        onPress={() => {
          haptics.select();
          open({ pathname: '/agents/[threadId]', params: { threadId: thread.id } });
        }}
        style={({ pressed }) => [chip, { maxWidth: 260, backgroundColor: pressed ? colors.s2 : colors.s1, borderColor: colors.line }]}>
        <AgentMark engine={thread.last?.engine} size={20} status={status} />
        <AppText variant="caption" color="tx" numberOfLines={1} style={{ flexShrink: 1 }}>
          {thread.title}
        </AppText>
        <AppText variant="caption" color={status === 'needs-you' ? 'amber' : 'mu'} numberOfLines={1}>
          {statusWords(thread.last?.status)}
        </AppText>
      </Pressable>
    </Arrival>
  );
}

const chip = {
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: space.xs,
  minHeight: 32,
  paddingHorizontal: space.sm,
  paddingVertical: space.xxs,
  borderRadius: radius.capsule,
  borderWidth: 1,
};

/** "0:42", "12:05" or "1:02:10" since `since`, ticking each second; null with no start. */
function useElapsed(since: string | null | undefined): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!since) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [since]);
  if (!since) return null;
  const start = Date.parse(since);
  if (Number.isNaN(start)) return null;
  return formatElapsed(Math.max(0, now - start));
}
