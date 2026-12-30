import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Pressable, RefreshControl, TextInput, View } from 'react-native';
import Animated, { Easing, FadeInUp, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { ApiError } from '@/api/client';
import { useDecide, usePendingDecisions } from '@/api/hub/decisions';
import { applySummary, useApply, useApplyQueue, type ApplyItem } from '@/api/hub/decisions-apply';
import { useDevices } from '@/api/hub/devices';
import { isLive, useThreads, type ThreadSummary } from '@/api/hub/threads';
import { useAgentProjects, useDeleteThread, useMoveThread, usePurgeThread, useRenameThread, useRestoreThread, useStopThread, useThreadBin } from '@/api/hub/threads-actions';
import { AppText } from '@/components/app-text';
import { AgentLogo } from '@/components/agent-logo';
import { ErrorState } from '@/components/error-state';
import { GlassButtonGroup } from '@/components/glass-button';
import { withHaptic } from '@/components/haptic-press';
import { Icon } from '@/components/icon';
import { ListRow } from '@/components/list-row';
import { LoadingRows } from '@/components/loading-skeleton';
import { refreshFailed } from '@/components/pull-refresh';
import { closeOpenDetail, hrefPath, TabRootHeader, useColumnActionsInTitle, useInSidebar, useOpenDetail, useSidebarSelection } from '@/components/split-view';
import { useAboveTabBar } from '@/components/tab-bar-inset';
import { useSheetState } from '@/components/use-sheet-state';
import { colors, radius, size, space, type } from '@/theme';
import { haptics } from '@/utils/haptics';

import { AgentMark } from './agent-mark';
import { chosenComputer, useComputerChoice } from './computer-store';
import { useFreshThreads } from './fresh-threads';
import { BinRow, CARD_LINE_INSET, CardCell, FilterPills, GroupHeader, ShowMoreRow, SwipeRow, ThreadRow, UndoBar, type CardPos, type HomeView } from './home-rows';
import { PickerSheet } from './picker-sheet';
import { usePinnedThreads } from './pinned-threads';
import { RenameSheet } from './rename-sheet';
import { isUnread, useSeenThreads } from './seen-threads';
import { GROUP_PREVIEW, homeGroups, type NeedsYouItem } from './thread-model';

/**
 * Agents home (design/02-agents/01-agents-home.png), with the web Code tab's
 * hierarchy: Needs you with inline Allow / Reply, Pinned, then each project,
 * each folder and "No folder" (a thread its agent started sits under it),
 * eight to a group before "Show N more". Filters: All, Working, Unread
 * (finished since you last opened it) and the Bin (restore, or delete for
 * good). Long-press a thread to rename, pin, move it to a project, stop it
 * or delete it (with Undo). The composer above the tab bar starts a thread.
 *
 * Reads `GET /api/agent/threads` (and `?bin=1`), `GET /api/agent/projects`,
 * `GET /api/decisions?surface=hub`, the Apply queue (Today + Needs me's
 * hooks) and `GET /api/devices`. A routine's change waiting for Apply is
 * applied from its row, as in Needs me.
 */

/** A row on its group's card: where it sits, and the card's edge (amber for Needs you). */
type Card = { pos: CardPos; tone: 'amber' | 'muted' };

type Item = (
  | { type: 'section'; key: string; title: string; count: number; tone: 'amber' | 'muted'; detail?: string | null; icon?: 'folder' | 'pin' | 'files' | null; onPress?: () => void }
  | { type: 'need'; key: string; item: NeedsYouItem }
  | { type: 'apply'; key: string; item: ApplyItem }
  | { type: 'thread'; key: string; thread: ThreadSummary; unread: boolean; withPlace: boolean; child: boolean }
  | { type: 'more'; key: string; group: string; count: number }
  | { type: 'bin'; key: string; thread: ThreadSummary }
  | { type: 'empty'; key: string; text: string }
) & { card?: Card };

/** The rows that sit on a card. Section headers and the empty line stay on the black. */
const ON_CARD: ReadonlySet<Item['type']> = new Set(['need', 'apply', 'thread', 'more', 'bin']);

/** Marks each run of card rows (a group) with where each row sits, so the rows draw one card between them. */
function withCards(list: Item[]): Item[] {
  return list.map((item, index) => {
    if (!ON_CARD.has(item.type)) return item;
    const before = list[index - 1];
    const after = list[index + 1];
    const first = !before || !ON_CARD.has(before.type);
    const last = !after || !ON_CARD.has(after.type);
    const pos: CardPos = first && last ? 'only' : first ? 'first' : last ? 'last' : 'middle';
    const tone = item.type === 'need' || item.type === 'apply' ? 'amber' : 'muted';
    return { ...item, card: { pos, tone } };
  });
}

/** How long Undo stays after a delete. */
const UNDO_MS = 5000;

export function AgentsHomeScreen() {
  const composerBottom = useAboveTabBar();
  // On an iPad the list sits beside the open thread: a row opens there and stays marked.
  const openDetail = useOpenDetail();
  const openPath = useSidebarSelection();
  const inSidebar = useInSidebar();
  const threads = useThreads();
  const decisions = usePendingDecisions();
  const decide = useDecide();
  const applyQueue = useApplyQueue();
  const apply = useApply();
  const devices = useDevices();
  const pinnedIds = usePinnedThreads((s) => s.ids);
  const togglePin = usePinnedThreads((s) => s.toggle);
  const seen = useSeenThreads((s) => s.seen);
  const startSeen = useSeenThreads((s) => s.start);
  const { deviceId, pick } = useComputerChoice();
  const computer = chosenComputer(devices.data, deviceId);
  const [picking, setPicking] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<HomeView>('all');
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [pulling, setPulling] = useState(false);
  const [answered, setAnswered] = useState<ReadonlySet<string>>(new Set());
  // Each sheet keeps its thread while it slides away.
  const actions = useSheetState<ThreadSummary>();
  const moving = useSheetState<ThreadSummary>();
  const renaming = useSheetState<ThreadSummary>();
  const binActions = useSheetState<ThreadSummary>();
  const actionsFor = actions.value;
  const [undo, setUndo] = useState<{ id: string; text: string } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bin = useThreadBin(view === 'bin');
  const projects = useAgentProjects(moving.visible);
  const rename = useRenameThread();
  const move = useMoveThread();
  const remove = useDeleteThread();
  const restore = useRestoreThread();
  const purge = usePurgeThread();
  const stop = useStopThread();

  // The first list this phone reads counts as seen: nothing starts out unread.
  useEffect(() => {
    if (threads.data) startSeen(threads.data);
  }, [threads.data, startSeen]);
  // A thread that appears after that (yours, or one an agent started) arrives with a slide and a glow.
  const noteFresh = useFreshThreads((s) => s.note);
  useEffect(() => {
    if (threads.data) noteFresh(threads.data.map((thread) => thread.id));
  }, [threads.data, noteFresh]);
  // Another filter: the rows under the pills fade across to the new list rather than swap at once.
  const reduced = useReducedMotion();
  const rowsFade = useSharedValue(1);
  const shownView = useRef(view);
  useEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    if (reduced) return;
    rowsFade.set(0.3);
    rowsFade.set(withTiming(1, { duration: ROWS_FADE_MS, easing: Easing.out(Easing.cubic) }));
  }, [view, reduced, rowsFade]);
  // iPad: where the floating tab bar takes the list's top row, search and + sit beside the title.
  const actionsInTitle = useColumnActionsInTitle();
  useEffect(() => () => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }, []);

  // Threads on the picked computer; a thread with no computer recorded shows everywhere.
  const onComputer = useMemo(() => (threads.data ?? []).filter((thread) => !computer || !thread.place.deviceId || thread.place.deviceId === computer.id), [threads.data, computer]);
  const unread = useMemo(() => (thread: ThreadSummary) => isUnread(thread, seen), [seen]);

  const groups = useMemo(() => {
    const open = (decisions.data ?? []).filter((decision) => !answered.has(decision.id));
    return homeGroups(onComputer, open, pinnedIds, query, { filter: view === 'bin' ? 'all' : view, unread });
  }, [onComputer, decisions.data, pinnedIds, query, view, unread, answered]);

  const counts = useMemo(() => {
    const roots = onComputer.filter((thread) => !thread.parentId);
    return { working: roots.filter((thread) => isLive(thread.last?.status)).length, unread: roots.filter(unread).length, bin: bin.data?.length };
  }, [onComputer, unread, bin.data]);

  // Routine changes held for Apply (the third kind of Needs you), filtered by the same search.
  const toApply = useMemo(() => {
    if (view !== 'all') return [];
    const q = query.trim().toLowerCase();
    return (applyQueue.data ?? []).filter((item) => !q || item.title.toLowerCase().includes(q) || applySummary(item).toLowerCase().includes(q));
  }, [applyQueue.data, query, view]);

  const items = useMemo<Item[]>(() => {
    const list: Item[] = [];
    if (view === 'bin') {
      const q = query.trim().toLowerCase();
      const rows = (bin.data ?? []).filter((thread) => !q || thread.title.toLowerCase().includes(q));
      for (const thread of rows) list.push({ type: 'bin', key: `bin-${thread.id}`, thread });
      if (!rows.length && bin.data) list.push({ type: 'empty', key: 'empty', text: q ? 'Nothing in the Bin matches that.' : 'The Bin is empty. Deleted threads stay here for 7 days.' });
      return withCards(list);
    }
    const needs = groups.needsYou.length + toApply.length;
    if (needs) {
      list.push({ type: 'section', key: 's-needs', title: 'Needs you', count: needs, tone: 'amber', onPress: () => router.push('/needs-me') });
      for (const item of groups.needsYou) list.push({ type: 'need', key: `n-${item.decision.id}`, item });
      for (const item of toApply) list.push({ type: 'apply', key: `ap-${item.id}`, item });
    }
    const addNode = (prefix: string, node: { thread: ThreadSummary; children: ThreadSummary[] }, withPlace: boolean) => {
      list.push({ type: 'thread', key: `${prefix}-${node.thread.id}`, thread: node.thread, unread: unread(node.thread), withPlace, child: false });
      for (const child of node.children) list.push({ type: 'thread', key: `${prefix}-${child.id}`, thread: child, unread: unread(child), withPlace: false, child: true });
    };
    if (groups.pinned.length) {
      list.push({ type: 'section', key: 's-pinned', title: 'Pinned', count: groups.pinned.length, tone: 'muted', icon: 'pin' });
      for (const node of groups.pinned) addNode('p', node, true);
    }
    for (const group of groups.groups) {
      list.push({ type: 'section', key: `s-${group.key}`, title: group.title, count: group.nodes.length, tone: 'muted', detail: group.detail, icon: group.kind === 'project' ? 'files' : group.kind === 'folder' ? 'folder' : null });
      const open = expanded.has(group.key) || group.nodes.length <= GROUP_PREVIEW + 1;
      for (const node of open ? group.nodes : group.nodes.slice(0, GROUP_PREVIEW)) addNode(group.key, node, false);
      if (!open) list.push({ type: 'more', key: `m-${group.key}`, group: group.key, count: group.nodes.length - GROUP_PREVIEW });
    }
    if (!list.length && threads.data) {
      const text = query.trim()
        ? 'No thread matches that.'
        : view === 'working'
          ? 'No agent is working right now.'
          : view === 'unread'
            ? 'All caught up.'
            : `No threads yet. Ask an agent below to start one${computer ? ` on ${computer.name}` : ''}.`;
      list.push({ type: 'empty', key: 'empty', text });
    }
    return withCards(list);
  }, [view, bin.data, query, groups, toApply, expanded, unread, threads.data, computer]);

  function openAsk(item: NeedsYouItem) {
    router.push({ pathname: '/needs-me/[id]', params: { id: item.decision.id } });
  }

  function allow(item: NeedsYouItem) {
    // A confirmation, or a request only the computer itself may approve: Needs me shows it in full.
    if (!item.inline) {
      openAsk(item);
      return;
    }
    haptics.tap();
    // Gone from the list at once; back if the answer fails. Mock mode answers in its store (useDecide).
    setAnswered((prev) => new Set(prev).add(item.decision.id));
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
          haptics.error();
          Alert.alert("Couldn't allow it", error instanceof Error ? error.message : 'Try again.');
        },
      },
    );
  }

  function showUndo(id: string, text: string) {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo({ id, text });
    undoTimer.current = setTimeout(() => setUndo(null), UNDO_MS);
  }

  function deleteThread(thread: ThreadSummary) {
    Alert.alert('Delete this thread?', 'It goes to the Bin, where you can restore it for 7 days.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(thread.id, {
            onSuccess: () => {
              haptics.success();
              showUndo(thread.id, 'Moved to the Bin.');
              // On an iPad, the deleted thread no longer stays open beside the list (read now, as the server answers).
              closeOpenDetail('agents', (path) => path === hrefPath(threadHref(thread.id)));
            },
            onError: (error) => Alert.alert("Couldn't delete it", error instanceof Error ? error.message : 'Try again.'),
          }),
      },
    ]);
  }

  function restoreThread(id: string) {
    restore.mutate(id, {
      onSuccess: () => haptics.success(),
      onError: (error) => Alert.alert("Couldn't restore it", error instanceof Error ? error.message : 'Try again.'),
    });
  }

  function onThreadAction(key: string, from?: ThreadSummary) {
    const thread = from ?? actionsFor;
    if (!thread) return;
    if (key === 'open') openDetail(threadHref(thread.id));
    if (key === 'rename') setTimeout(() => renaming.open(thread), MODAL_SWAP_MS);
    if (key === 'pin') {
      haptics.select();
      togglePin(thread.id);
    }
    if (key === 'move') setTimeout(() => moving.open(thread), MODAL_SWAP_MS);
    if (key === 'stop' && thread.last) stop.mutate({ threadId: thread.id, jobId: thread.last.id }, { onError: (error) => Alert.alert("Couldn't stop", error instanceof Error ? error.message : 'Try again.') });
    if (key === 'delete') setTimeout(() => deleteThread(thread), MODAL_SWAP_MS);
  }

  function pull() {
    setPulling(true);
    haptics.tick();
    void Promise.allSettled([threads.refetch(), decisions.refetch(), devices.refetch(), ...(view === 'bin' ? [bin.refetch()] : [])])
      .then((results) => (refreshFailed(results) ? haptics.error() : haptics.select()))
      .finally(() => setPulling(false));
  }

  const loading = view === 'bin' ? bin.isPending : threads.isPending && !threads.data;
  const failed = view === 'bin' ? bin.isError && !bin.data : threads.isError && !threads.data;
  const live = Boolean(actionsFor && isLive(actionsFor.last?.status));
  const actionOptions = actionsFor
    ? [
        { key: 'open', label: 'Open' },
        { key: 'rename', label: 'Rename' },
        { key: 'pin', label: pinnedIds.includes(actionsFor.id) ? 'Unpin' : 'Pin' },
        { key: 'move', label: actionsFor.project ? 'Move to another project' : 'Move to a project' },
        ...(live ? [{ key: 'stop', label: 'Stop the agent' }] : []),
        // The web refuses to delete a thread while its agent works.
        ...(live ? [] : [{ key: 'delete', label: 'Delete' }]),
      ]
    : [];

  const headerActions = () => (
    <GlassButtonGroup
      items={[
        {
          icon: 'search',
          label: searching ? 'Close search' : 'Search threads',
          selected: searching,
          onPress: () => {
            setSearching((on) => !on);
            setQuery('');
          },
        },
        { icon: 'add', label: 'New thread', onPress: () => router.push('/new-thread') },
      ]}
    />
  );
  const capsule = (
    <ComputerCapsule name={computer?.name ?? (devices.isError ? 'No computer' : devices.isPending ? 'Computers' : 'Pair a computer')} online={computer?.online ?? false} onPress={() => setPicking(true)} />
  );

  function renderRow(item: Item) {
    switch (item.type) {
      case 'section':
        return <GroupHeader title={item.title} count={item.count} tone={item.tone} detail={item.detail} icon={item.icon} onPress={item.onPress} />;
      case 'need':
        return (
          <ListRow
            title={item.item.title}
            subtitle={item.item.subtitle}
            subtitleTone="amber"
            leading={<AgentMark engine={item.item.engine} size={44} status="needs-you" />}
            actionLabel={item.item.action}
            actionTone={item.item.action === 'Allow' ? 'light' : 'dark'}
            onAction={() => (item.item.action === 'Allow' ? allow(item.item) : openAsk(item.item))}
            onPress={() => openAsk(item.item)}
            onCard
          />
        );
      case 'apply':
        return (
          <ListRow
            title={item.item.title}
            subtitle={applySummary(item.item)}
            subtitleTone="amber"
            leading={<AgentLogo engine={null} kind="routine" size={44} status="needs-you" />}
            actionLabel="Apply"
            actionTone="dark"
            // It leaves the list at once and comes back if Apply fails (useApply).
            onAction={() => apply.mutate(item.item, { onError: (error) => Alert.alert("Couldn't apply it", error.message) })}
            onPress={() => router.push('/needs-me')}
            onCard
          />
        );
      case 'thread': {
        const thread = item.thread;
        const pinned = pinnedIds.includes(thread.id);
        const working = isLive(thread.last?.status);
        return (
          <SwipeRow
            left={{
              label: pinned ? 'Unpin' : 'Pin',
              icon: pinned ? 'unpin' : 'pin',
              tone: 'blue',
              onPress: () => {
                haptics.select();
                togglePin(thread.id);
              },
            }}
            // The web refuses to delete a thread while its agent works: there the swipe stops it instead.
            right={
              working && thread.last
                ? { label: 'Stop', icon: 'stop', tone: 'muted', onPress: () => onThreadAction('stop', thread) }
                : working
                  ? undefined
                  : { label: 'Delete', icon: 'trash', tone: 'red', onPress: () => deleteThread(thread) }
            }>
          <ThreadRow
            thread={item.thread}
            unread={item.unread}
            withPlace={item.withPlace}
            child={item.child}
            selected={openPath !== null && openPath === hrefPath(threadHref(item.thread.id))}
            onPress={() => openDetail(threadHref(item.thread.id))}
            onLongPress={() => actions.open(item.thread)}
          />
          </SwipeRow>
        );
      }
      case 'more':
        return <ShowMoreRow count={item.count} onPress={() => setExpanded((prev) => new Set(prev).add(item.group))} />;
      case 'bin':
        return <BinRow thread={item.thread} onPress={() => binActions.open(item.thread)} />;
      case 'empty':
        return (
          <AppText variant="callout" style={{ color: colors.mu, paddingTop: space.xxl, textAlign: 'center' }}>
            {item.text}
          </AppText>
        );
    }
  }

  return (
    <>
      <TabRootHeader actionsInTitle right={headerActions} />
      <FlashList
        data={items}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.type}
        extraData={openPath}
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
              {actionsInTitle ? headerActions() : capsule}
            </View>
            {/* Under the title when search and + took its place: the computer's whole name fits there too. */}
            {actionsInTitle ? <View style={{ flexDirection: 'row' }}>{capsule}</View> : null}
            {searching ? (
              <Animated.View
                entering={FadeInUp.duration(220)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 44, paddingHorizontal: space.lg, borderRadius: radius.capsule, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line }}>
                <Icon name="search" size={16} color={colors.mu} />
                <TextInput
                  autoFocus
                  value={query}
                  onChangeText={setQuery}
                  placeholder={view === 'bin' ? 'Search the Bin' : 'Search threads'}
                  placeholderTextColor={colors.mu}
                  accessibilityLabel="Search threads"
                  returnKeyType="search"
                  style={[type.body, { flex: 1 }]}
                />
              </Animated.View>
            ) : null}
            <FilterPills selected={view} counts={{ working: counts.working, unread: counts.unread, bin: counts.bin }} onPick={setView} />
            {loading ? <LoadingRows /> : null}
            {failed ? (
              <View style={{ paddingTop: space.xxl }}>
                <ErrorState title={view === 'bin' ? "Couldn't load the Bin" : "Couldn't load threads"} onRetry={() => void (view === 'bin' ? bin.refetch() : threads.refetch())} />
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <RowsFade fade={rowsFade}>
            {item.card ? (
              <CardCell pos={item.card.pos} tone={item.card.tone} lineInset={CARD_LINE_INSET}>
                {/* A Needs you row keeps its own padding: inset it to the card's. */}
                {item.type === 'need' || item.type === 'apply' ? <View style={{ paddingHorizontal: 10 }}>{renderRow(item)}</View> : renderRow(item)}
              </CardCell>
            ) : (
              renderRow(item)
            )}
          </RowsFade>
        )}
      />
      {/* Just above the tab bar (see useAboveTabBar for why the inset already holds the bar on iOS).
          Not in the column beside a thread on an iPad: the thread has its own composer, and + opens New thread. */}
      {inSidebar ? null : <ComposerLauncher bottom={composerBottom} />}
      {undo ? (
        <UndoBar
          text={undo.text}
          bottom={inSidebar ? composerBottom : composerBottom + size.composer + space.md}
          onUndo={() => {
            restoreThread(undo.id);
            setUndo(null);
          }}
        />
      ) : null}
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
      <PickerSheet visible={actions.visible} title={actionsFor?.title ?? 'Thread'} options={actionOptions} onPick={(key) => onThreadAction(key)} onClose={actions.close} />
      <PickerSheet
        visible={moving.visible}
        title="Move to a project"
        selectedKey={moving.value ? (moving.value.project?.id ?? 'none') : null}
        options={[
          { key: 'none', label: 'No project', detail: 'Grouped by its folder' },
          ...(projects.data ?? []).map((project) => ({ key: project.id, label: project.name, detail: project.folder ?? undefined })),
          // Where the projects are not listed, say why rather than show "No project" alone.
          ...(projects.isPending
            ? [{ key: 'state', label: 'Reading your projects…', disabled: true }]
            : projects.isError
              ? [{ key: 'state', label: "Couldn't read your projects", detail: 'Try again in a moment.', disabled: true }]
              : !projects.data?.length
                ? [{ key: 'state', label: 'No projects yet', detail: 'Make one in the Code tab on the web.', disabled: true }]
                : []),
        ]}
        onPick={(key) => {
          const thread = moving.value;
          if (!thread || key === 'state') return;
          const project = key === 'none' ? null : (projects.data ?? []).find((row) => row.id === key);
          if (project === undefined) return;
          haptics.select();
          move.mutate({ id: thread.id, project: project ? { id: project.id, name: project.name } : null }, { onError: (error) => Alert.alert("Couldn't move it", error instanceof Error ? error.message : 'Try again.') });
        }}
        onClose={moving.close}
      />
      <PickerSheet
        visible={binActions.visible}
        title={binActions.value?.title ?? 'Thread'}
        options={[
          { key: 'restore', label: 'Restore' },
          { key: 'purge', label: 'Delete for good' },
        ]}
        onPick={(key) => {
          const thread = binActions.value;
          if (!thread) return;
          if (key === 'restore') restoreThread(thread.id);
          if (key === 'purge') {
            setTimeout(() => Alert.alert('Delete it for good?', 'The thread and its turns go, and this cannot be undone.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete for good',
                style: 'destructive',
                onPress: () =>
                  purge.mutate(thread.id, {
                    onSuccess: () => haptics.success(),
                    onError: (error) => Alert.alert("Couldn't delete it", error instanceof Error ? error.message : 'Try again.'),
                  }),
              },
            ]), MODAL_SWAP_MS);
          }
        }}
        onClose={binActions.close}
      />
      <RenameSheet
        visible={renaming.visible}
        formKey={renaming.opened}
        title={renaming.value?.title ?? ''}
        onSave={(title) => {
          const thread = renaming.value;
          if (thread) rename.mutate({ id: thread.id, title }, { onError: (error) => Alert.alert("Couldn't rename it", error instanceof Error ? error.message : 'Try again.') });
        }}
        onClose={renaming.close}
      />
    </>
  );
}

/** How long the rows take to fade across to another filter's list (ms). */
const ROWS_FADE_MS = 240;

/** The rows' fade on a change of filter: one shared value, so a recycled cell follows it too. */
function RowsFade({ fade, children }: { fade: SharedValue<number>; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: fade.get() }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** One sheet closes before the next opens (iOS presents one at a time). */
const MODAL_SWAP_MS = 350;

/** The computer capsule next to the title: online dot, name, chevron. */
function ComputerCapsule({ name, online, onPress }: { name: string; online: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Computer: ${name}, ${online ? 'online' : 'offline'}. Change computer`}
      onPress={withHaptic(onPress)}
      style={({ pressed }) => ({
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
        opacity: pressed ? 0.6 : 1,
      })}>
      <View style={{ width: 7, height: 7, borderRadius: radius.capsule, backgroundColor: online ? colors.green : colors.mu2, boxShadow: online ? `0 0 0 3px ${colors.greenRing}` : undefined }} />
      <AppText variant="callout" numberOfLines={1} style={{ flexShrink: 1, color: colors.tx2, fontWeight: '500' }}>
        {name}
      </AppText>
      <Icon name="chevronDown" size={13} color={colors.mu} />
    </Pressable>
  );
}

function threadHref(threadId: string) {
  return { pathname: '/agents/[threadId]', params: { threadId } } as const;
}

/** "Ask an agent…" above the tab bar. It opens New thread, where the prompt is written. */
function ComposerLauncher({ bottom }: { bottom: number }) {
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 14, right: 14, bottom }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ask an agent. Opens New thread"
        onPress={withHaptic(() => router.push('/new-thread'))}
        // Pressed, the composer gives a little, so the tap is felt before New thread rises.
        style={({ pressed }) => ({
          transform: [{ scale: pressed ? 0.98 : 1 }],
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
        })}>
        <View style={{ width: 40, height: 40, borderRadius: radius.capsule, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="add" size={20} color={colors.tx2} />
        </View>
        <AppText variant="body" style={{ flex: 1, color: colors.mu }}>
          Ask an agent…
        </AppText>
        {/* Send stays dim until New thread has a prompt; voice is not built, so no mic or waveform here. */}
        <View style={{ width: 40, height: 40, borderRadius: radius.capsule, backgroundColor: colors.accent, opacity: 0.55, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="send" size={18} color={colors.bg} />
        </View>
      </Pressable>
    </View>
  );
}
