import { FlashList } from '@shopify/flash-list';
import { Link, Stack, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@/api/client';
import { config } from '@/api/config';
import { decisionKeys, useDecide, usePendingDecisions, type Decision } from '@/api/hub/decisions';
import { applySummary, useApply, useApplyQueue, type ApplyItem } from '@/api/hub/decisions-apply';
import { useDevices } from '@/api/hub/devices';
import { useShell } from '@/api/hub/shell';
import { useThreads, type ThreadSummary } from '@/api/hub/threads';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { Icon } from '@/components/icon';
import { ListRow } from '@/components/list-row';
import { LoadingRows } from '@/components/loading-skeleton';
import { colors, radius, size, space, type } from '@/theme';
import { relativeTime } from '@/utils/relative-time';

import { AgentMark } from './agent-mark';
import { chosenComputer, useComputerChoice } from './computer-store';
import { PickerSheet } from './picker-sheet';
import { usePinnedThreads } from './pinned-threads';
import { homeGroups, rowStatus, rowSubtitle, type NeedsYouItem } from './thread-model';

/**
 * Agents home (design/02-agents/01-agents-home.png): Needs you with inline
 * Allow / Reply, Pinned and Active threads on the picked computer, and the
 * composer above the tab bar that starts a thread.
 *
 * Reads `GET /api/agent/threads`, `GET /api/decisions?surface=hub` and the
 * Apply queue (Today + Needs me's hooks), and `GET /api/devices`. A routine's
 * change waiting for Apply is applied from its row, as in Needs me.
 */

type Item =
  | { type: 'section'; key: string; title: string; count: number; tone: 'amber' | 'muted'; onPress?: () => void }
  | { type: 'need'; key: string; item: NeedsYouItem }
  | { type: 'apply'; key: string; item: ApplyItem }
  | { type: 'thread'; key: string; thread: ThreadSummary }
  | { type: 'empty'; key: string; text: string };

export function AgentsHomeScreen() {
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const shell = useShell();
  const threads = useThreads();
  const decisions = usePendingDecisions();
  const decide = useDecide();
  const applyQueue = useApplyQueue();
  const apply = useApply();
  const devices = useDevices();
  const pinnedIds = usePinnedThreads((s) => s.ids);
  const { deviceId, pick } = useComputerChoice();
  const computer = chosenComputer(devices.data, deviceId);
  const [picking, setPicking] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [pulling, setPulling] = useState(false);
  const [answered, setAnswered] = useState<ReadonlySet<string>>(new Set());
  const initial = shell.data?.user.name.trim().charAt(0).toUpperCase() || 'A';

  const groups = useMemo(() => {
    // Threads on the picked computer; a thread with no computer recorded shows everywhere.
    const onComputer = (threads.data ?? []).filter((thread) => !computer || !thread.place.deviceId || thread.place.deviceId === computer.id);
    const open = (decisions.data ?? []).filter((decision) => !answered.has(decision.id));
    return homeGroups(onComputer, open, pinnedIds, query);
  }, [threads.data, decisions.data, pinnedIds, query, computer, answered]);

  // Routine changes held for Apply (the third kind of Needs you), filtered by the same search.
  const toApply = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (applyQueue.data ?? []).filter((item) => !q || item.title.toLowerCase().includes(q) || applySummary(item).toLowerCase().includes(q));
  }, [applyQueue.data, query]);

  const items = useMemo<Item[]>(() => {
    const list: Item[] = [];
    const needs = groups.needsYou.length + toApply.length;
    if (needs) {
      list.push({ type: 'section', key: 's-needs', title: 'Needs you', count: needs, tone: 'amber', onPress: () => router.push('/needs-me') });
      for (const item of groups.needsYou) list.push({ type: 'need', key: `n-${item.decision.id}`, item });
      for (const item of toApply) list.push({ type: 'apply', key: `ap-${item.id}`, item });
    }
    if (groups.pinned.length) {
      list.push({ type: 'section', key: 's-pinned', title: 'Pinned', count: groups.pinned.length, tone: 'muted' });
      for (const thread of groups.pinned) list.push({ type: 'thread', key: `p-${thread.id}`, thread });
    }
    if (groups.active.length) {
      list.push({ type: 'section', key: 's-active', title: 'Active', count: groups.active.length, tone: 'muted' });
      for (const thread of groups.active) list.push({ type: 'thread', key: `a-${thread.id}`, thread });
    }
    if (!list.length && threads.data) {
      list.push({ type: 'empty', key: 'empty', text: query.trim() ? 'No thread matches that.' : `No threads yet. Ask an agent below to start one${computer ? ` on ${computer.name}` : ''}.` });
    }
    return list;
  }, [groups, toApply, threads.data, query, computer]);

  function openAsk(item: NeedsYouItem) {
    router.push({ pathname: '/needs-me/[id]', params: { id: item.decision.id } });
  }

  function allow(item: NeedsYouItem) {
    // A confirmation, or a request only the computer itself may approve: Needs me shows it in full.
    if (!item.inline) {
      openAsk(item);
      return;
    }
    // Gone from the list at once; back if the answer fails.
    setAnswered((prev) => new Set(prev).add(item.decision.id));
    if (config.useMocks) {
      client.setQueryData<Decision[]>(decisionKeys.pending(), (prev) => prev?.filter((row) => row.id !== item.decision.id));
      return;
    }
    decide.mutate(
      { id: item.decision.id, decision: 'allow' },
      {
        onError: (error) => {
          // Answered somewhere else first: it stays gone.
          if (error instanceof ApiError && error.status === 409) return;
          setAnswered((prev) => {
            const next = new Set(prev);
            next.delete(item.decision.id);
            return next;
          });
          Alert.alert("Couldn't allow it", error instanceof Error ? error.message : 'Try again.');
        },
      },
    );
  }

  function pull() {
    setPulling(true);
    void Promise.allSettled([threads.refetch(), decisions.refetch(), devices.refetch()]).finally(() => setPulling(false));
  }

  const loading = threads.isPending && !threads.data;
  const failed = threads.isError && !threads.data;

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Link href="/account" asChild>
              <Pressable accessibilityRole="button" accessibilityLabel="Account">
                <Avatar kind="person" initial={initial} size={40} />
              </Pressable>
            </Link>
          ),
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GlassButton
                icon="search"
                label={searching ? 'Close search' : 'Search threads'}
                onPress={() => {
                  setSearching((on) => !on);
                  setQuery('');
                }}
              />
              <GlassButton icon="add" label="New thread" onPress={() => router.push('/new-thread')} />
            </View>
          ),
        }}
      />
      <FlashList
        data={items}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.type}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ paddingHorizontal: space.screen, paddingBottom: 200 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={colors.tx2} />}
        ListHeaderComponent={
          <View style={{ gap: space.md, paddingBottom: space.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 44 }}>
              <AppText variant="largeTitle" accessibilityRole="header">
                Agents
              </AppText>
              <ComputerCapsule name={computer?.name ?? (devices.isError ? 'No computer' : devices.isPending ? 'Computers' : 'Pair a computer')} online={computer?.online ?? false} onPress={() => setPicking(true)} />
            </View>
            {searching ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 44, paddingHorizontal: space.lg, borderRadius: radius.capsule, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line }}>
                <Icon name="search" size={16} color={colors.mu} />
                <TextInput
                  autoFocus
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search threads"
                  placeholderTextColor={colors.mu}
                  accessibilityLabel="Search threads"
                  returnKeyType="search"
                  style={[type.body, { flex: 1 }]}
                />
              </View>
            ) : null}
            {loading ? <LoadingRows /> : null}
            {failed ? (
              <View style={{ paddingTop: space.xxl }}>
                <ErrorState title="Couldn't load threads" onRetry={() => void threads.refetch()} />
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          switch (item.type) {
            case 'section':
              return <GroupHeader title={item.title} count={item.count} tone={item.tone} onPress={item.onPress} />;
            case 'need':
              return (
                <ListRow
                  title={item.item.title}
                  subtitle={item.item.subtitle}
                  subtitleTone="amber"
                  leading={<AgentMark engine={item.item.engine} size={50} status="needs-you" />}
                  actionLabel={item.item.action}
                  actionTone={item.item.action === 'Allow' ? 'light' : 'dark'}
                  onAction={() => (item.item.action === 'Allow' ? allow(item.item) : openAsk(item.item))}
                  onPress={() => openAsk(item.item)}
                />
              );
            case 'apply':
              return (
                <ListRow
                  title={item.item.title}
                  subtitle={applySummary(item.item)}
                  subtitleTone="amber"
                  leading={<Avatar kind="agent" agent="routine" size={50} status="needs-you" />}
                  actionLabel="Apply"
                  actionTone="dark"
                  // It leaves the list at once and comes back if Apply fails (useApply).
                  onAction={() => apply.mutate(item.item, { onError: (error) => Alert.alert("Couldn't apply it", error.message) })}
                  onPress={() => router.push('/needs-me')}
                />
              );
            case 'thread':
              return (
                <ListRow
                  title={item.thread.title}
                  subtitle={rowSubtitle(item.thread)}
                  time={relativeTime(item.thread.updatedAt)}
                  leading={<AgentMark engine={item.thread.last?.engine} size={50} status={rowStatus(item.thread.last?.status)} />}
                  onPress={() => router.push({ pathname: '/agents/[threadId]', params: { threadId: item.thread.id } })}
                />
              );
            case 'empty':
              return (
                <AppText variant="callout" style={{ color: colors.mu, paddingTop: space.xxl, textAlign: 'center' }}>
                  {item.text}
                </AppText>
              );
          }
        }}
      />
      {/* iOS draws the floating tab bar over the screen: the composer sits just above it. */}
      <ComposerLauncher bottom={process.env.EXPO_OS === 'ios' ? insets.bottom + size.tabBar + space.xxs : space.md} />
      <PickerSheet
        visible={picking}
        title="Computer"
        selectedKey={computer?.id}
        empty={devices.isError ? 'Sign in on this phone to see your computers. A pasted key cannot list them.' : 'No computer is paired yet. Pair one from the account sheet.'}
        options={(devices.data ?? []).map((device) => ({
          key: device.id,
          label: device.name,
          detail: device.online ? 'Online' : 'Offline',
          leading: <View style={{ width: 8, height: 8, borderRadius: radius.capsule, backgroundColor: device.online ? colors.green : colors.mu2 }} />,
        }))}
        onPick={pick}
        onClose={() => setPicking(false)}
      />
    </>
  );
}

/** The computer capsule next to the title: online dot, name, chevron. */
function ComputerCapsule({ name, online, onPress }: { name: string; online: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Computer: ${name}, ${online ? 'online' : 'offline'}. Change computer`}
      onPress={onPress}
      style={{
        flexShrink: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        height: 36,
        paddingLeft: 12,
        paddingRight: 11,
        borderRadius: radius.capsule,
        backgroundColor: colors.s1,
        borderWidth: 1,
        borderColor: colors.line,
      }}>
      <View style={{ width: 7, height: 7, borderRadius: radius.capsule, backgroundColor: online ? colors.green : colors.mu2, boxShadow: online ? `0 0 0 3px ${colors.greenRing}` : undefined }} />
      <AppText variant="callout" numberOfLines={1} style={{ flexShrink: 1, color: colors.tx2, fontWeight: '500' }}>
        {name}
      </AppText>
      <Icon name="chevronDown" size={13} color={colors.mu} />
    </Pressable>
  );
}

/** NEEDS YOU / PINNED / ACTIVE with the count on the right. Needs you opens Needs me. */
function GroupHeader({ title, count, tone, onPress }: { title: string; count: number; tone: 'amber' | 'muted'; onPress?: () => void }) {
  const amber = tone === 'amber';
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'header'}
      accessibilityLabel={onPress ? `${title}, ${count}. Open Needs me` : `${title}, ${count}`}
      disabled={!onPress}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.xxl, paddingBottom: space.xs, paddingHorizontal: 2 }}>
      <AppText variant="section" style={amber ? { color: colors.amber } : null}>
        {title}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <AppText variant="callout" style={{ color: amber ? colors.amber : colors.mu2 }}>
          {count}
        </AppText>
        {onPress ? <Icon name="chevronRight" size={13} color={colors.amber} /> : null}
      </View>
    </Pressable>
  );
}

/** "Ask an agent…" above the tab bar. It opens New thread, where the prompt is written. */
function ComposerLauncher({ bottom }: { bottom: number }) {
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 14, right: 14, bottom }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ask an agent. Opens New thread"
        onPress={() => router.push('/new-thread')}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.sm,
          height: size.composer + 2,
          paddingHorizontal: 7,
          borderRadius: radius.capsule,
          backgroundColor: colors.composerGlass,
          borderWidth: 1,
          borderColor: colors.glassLine,
          boxShadow: `0 10px 34px ${colors.shadow}`,
        }}>
        <View style={{ width: 40, height: 40, borderRadius: radius.capsule, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="add" size={20} color={colors.tx2} />
        </View>
        <AppText variant="body" style={{ flex: 1, color: colors.mu }}>
          Ask an agent…
        </AppText>
        <Icon name="mic" size={20} color={colors.tx2} />
        <View style={{ width: 40, height: 40, borderRadius: radius.capsule, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="waveform" size={18} color={colors.bg} />
        </View>
      </Pressable>
    </View>
  );
}
