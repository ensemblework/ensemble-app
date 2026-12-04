import { Link, Stack, router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View, useWindowDimensions, type ListViewToken } from 'react-native';

import { ENSEMBLE_BOARD_TITLE, ENSEMBLE_COLUMNS, useBoard, useBoards, useCreateCard, useMoveCard, type BoardCard as Card, type BoardColumnView } from '@/api/hub/boards';
import { useLiveJobs, type LiveJob } from '@/api/hub/boards-jobs';
import { labelColor, useBoardLabels } from '@/api/hub/labels';
import { ENSEMBLE_BOARD_ID } from '@/api/hub/pages-tree';
import { useShell } from '@/api/hub/shell';
import { AppText } from '@/components/app-text';
import { Avatar, type AgentKind } from '@/components/avatar';
import { BoardCard } from '@/components/board-card';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { colors, radius, space } from '@/theme';

import { agentOf, shortDueLabel, tagTone } from './format';
import { boardHref, pageHref } from './links';
import { MenuSheet, type MenuItem } from './menu-sheet';

/** Column width and gap from the mockup: 325 pt columns, 12 pt apart, the next one peeking. */
const COLUMN = 325;
const GAP = 12;
const IN_PROGRESS = ENSEMBLE_COLUMNS.findIndex((column) => column.id === 'in_progress');

/**
 * A board, one column per swipe (design/05-pages-and-boards/03-board.png): the Ensemble board
 * (tasks by status) or a custom board (pages in columns). Pills jump to a column; each card shows
 * exactly one tag. Tap a card to open its page; hold it to move it to another column.
 */
export function BoardScreen({ boardId }: { boardId: string }) {
  const shell = useShell();
  const name = shell.data?.user.name.trim() || 'You';
  const initial = name.charAt(0).toUpperCase() || 'A';
  const board = useBoard(boardId);
  const boards = useBoards();
  const labels = useBoardLabels(boardId);
  const move = useMoveCard(boardId);
  const jobs = useLiveJobs();
  const create = useCreateCard(boardId);
  const { width } = useWindowDimensions();
  const columnWidth = Math.min(COLUMN, width - space.screen * 2 - 20);

  // The Ensemble board opens on In progress, the work going on now (as in the mockup).
  const [current, setCurrent] = useState(boardId === ENSEMBLE_BOARD_ID ? IN_PROGRESS : 0);
  const [label, setLabel] = useState<string | null>(null);
  const [menu, setMenu] = useState<'boards' | 'filter' | null>(null);
  const [moving, setMoving] = useState<Card | null>(null);
  const [pulling, setPulling] = useState(false);
  const list = useRef<FlatList<BoardColumnView>>(null);

  const view = board.data;
  const columns = useMemo(
    () => (view ? view.columns.map((column) => ({ ...column, cards: label ? column.cards.filter((card) => card.label === label) : column.cards })) : []),
    [view, label],
  );
  const title = view?.title ?? (boardId === ENSEMBLE_BOARD_ID ? ENSEMBLE_BOARD_TITLE : boards.data?.find((each) => each.id === boardId)?.title ?? 'Board');
  const labelNames = useMemo(() => {
    const names = new Set<string>();
    for (const column of view?.columns ?? []) for (const card of column.cards) if (card.label) names.add(card.label);
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [view]);

  // FlatList refuses a new viewability callback after the first render: make it once.
  const [viewability] = useState(() => [
    {
      viewabilityConfig: { itemVisiblePercentThreshold: 60 },
      onViewableItemsChanged: ({ viewableItems }: { viewableItems: ListViewToken[] }) => {
        const first = viewableItems.find((item) => item.isViewable);
        if (first?.index != null) setCurrent(first.index);
      },
    },
  ]);

  function jump(index: number) {
    setCurrent(index);
    list.current?.scrollToOffset({ offset: index * (columnWidth + GAP), animated: true });
  }

  function pull() {
    setPulling(true);
    void Promise.allSettled([board.refetch(), labels.refetch()]).finally(() => setPulling(false));
  }

  function newCard() {
    const column = columns[current];
    if (!column || create.isPending) return;
    create.mutate(column, { onSuccess: (card) => router.push(pageHref(card)) });
  }

  const boardItems: MenuItem[] = [
    { key: ENSEMBLE_BOARD_ID, label: ENSEMBLE_BOARD_TITLE, selected: boardId === ENSEMBLE_BOARD_ID },
    ...(boards.data ?? []).map((each) => ({ key: each.id, label: each.title, selected: each.id === boardId })),
  ];
  const filterItems: MenuItem[] = [{ key: '', label: 'All labels', selected: label === null }, ...labelNames.map((name) => ({ key: name, label: name, selected: label === name }))];
  const moveItems: MenuItem[] = moving
    ? columns.filter((column) => !column.cards.some((card) => card.id === moving.id)).map((column) => ({ key: column.id, label: `Move to ${column.name}` }))
    : [];

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Link href="/account" asChild>
              <Pressable accessibilityLabel="Account">
                <Avatar kind="person" initial={initial} size={40} />
              </Pressable>
            </Link>
          ),
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GlassButton icon="filter" label={label ? `Filtered by ${label}` : 'Filter by label'} onPress={() => setMenu('filter')} />
              <GlassButton icon="add" label="New card" onPress={newCard} />
            </View>
          ),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ paddingBottom: 140 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={colors.tx2} />}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}. Choose another board`}
          onPress={() => setMenu('boards')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.screen, alignSelf: 'flex-start' }}>
          <AppText variant="largeTitle" numberOfLines={1} style={{ flexShrink: 1 }}>
            {title}
          </AppText>
          <Icon name="chevronDown" size={18} color={colors.mu} />
        </Pressable>

        {board.isPending ? (
          <BoardLoading width={columnWidth} />
        ) : board.isError || !view ? (
          <View style={{ paddingTop: space.xxl }}>
            <ErrorState title="Couldn't load this board" onRetry={() => void board.refetch()} />
          </View>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.screen, paddingTop: space.lg, paddingBottom: space.lg }}>
              {columns.map((column, index) => (
                <ColumnPill key={column.id} name={column.name} count={column.cards.length} selected={index === current} onPress={() => jump(index)} />
              ))}
            </ScrollView>
            <FlatList
              ref={list}
              horizontal
              data={columns}
              keyExtractor={(column) => column.id}
              showsHorizontalScrollIndicator={false}
              decelerationRate="fast"
              snapToInterval={columnWidth + GAP}
              snapToAlignment="start"
              disableIntervalMomentum
              contentContainerStyle={{ paddingHorizontal: space.screen, gap: GAP }}
              initialScrollIndex={Math.min(current, Math.max(0, columns.length - 1))}
              getItemLayout={(_data, index) => ({ length: columnWidth + GAP, offset: (columnWidth + GAP) * index, index })}
              viewabilityConfigCallbackPairs={viewability}
              renderItem={({ item: column, index }) => (
                <View style={{ width: columnWidth, gap: 10, opacity: index === current ? 1 : 0.45 }}>
                  {column.cards.length ? (
                    column.cards.map((card) => (
                      <CardView key={card.id} card={card} job={jobs.data?.get(card.id)} me={{ name, initial }} done={view.id === ENSEMBLE_BOARD_ID && column.id === 'done'} tone={card.label ? tagTone(labelColor(card.label, labels.data)) : undefined} onLongPress={() => setMoving(card)} />
                    ))
                  ) : (
                    <AppText variant="callout" style={{ color: colors.mu, paddingVertical: space.lg, paddingHorizontal: 2 }}>
                      {label ? `Nothing labelled ${label} here.` : `Nothing in ${column.name}.`}
                    </AppText>
                  )}
                </View>
              )}
            />
            <Dots count={columns.length} current={current} />
          </>
        )}
      </ScrollView>

      <MenuSheet visible={menu === 'boards'} title="Boards" items={boardItems} onClose={() => setMenu(null)} onSelect={(key) => key !== boardId && router.replace(boardHref(key))} />
      <MenuSheet visible={menu === 'filter'} title="Show cards labelled" items={filterItems} onClose={() => setMenu(null)} onSelect={(key) => setLabel(key || null)} />
      <MenuSheet
        visible={moving !== null}
        title={moving?.title}
        items={moveItems}
        onClose={() => setMoving(null)}
        onSelect={(key) => {
          const to = view?.columns.find((column) => column.id === key);
          if (moving && to) move.mutate({ card: moving, to });
        }}
      />
    </>
  );
}

function CardView({ card, job, me, done, tone, onLongPress }: { card: Card; job?: LiveJob; me: { name: string; initial: string }; done: boolean; tone?: ReturnType<typeof tagTone>; onLongPress: () => void }) {
  const due = card.due ? shortDueLabel(card.due) : undefined;
  const footer = cardFooter(card, me, job);
  return (
    <BoardCard
      title={card.title}
      tag={card.label ?? undefined}
      tagTone={tone}
      footer={done ? 'Done' : undefined}
      avatar={done ? undefined : footer?.avatar}
      status={done ? undefined : footer?.status}
      statusLive={!done && footer?.live}
      date={done ? undefined : due}
      accessibilityHint="Opens the page. Hold to move it to another column."
      onPress={() => router.push(pageHref({ kind: card.kind, id: card.id }))}
      onLongPress={onLongPress}
    />
  );
}

type Footer = { avatar?: { kind: 'person'; initial: string } | { kind: 'agent'; agent: AgentKind }; status?: string; live?: boolean };

/** The card's footer: the agent at work on it, else who has it. */
function cardFooter(card: Card, me: { name: string; initial: string }, job?: LiveJob): Footer | null {
  if (job) {
    const agent = agentOf(`${job.provider ?? ''} ${job.model ?? ''}`);
    const who = agent?.name ?? 'An agent';
    const avatar = agent ? ({ kind: 'agent', agent: agent.kind } as const) : undefined;
    if (job.status === 'queued') return { avatar, status: `${who} is queued` };
    if (job.status === 'waiting_approval') return { avatar, status: `${who} is waiting` };
    return { avatar, status: `${who} is working`, live: true };
  }
  if (card.owner === 'me') return { avatar: { kind: 'person', initial: me.initial }, status: me.name };
  if (card.owner === 'agent') return { status: 'With an agent' };
  if (card.owner === 'node') return { status: card.assignee ?? 'With a node' };
  return null;
}

function ColumnPill({ name, count, selected, onPress }: { name: string; count: number; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={`${name}, ${count}`}
      onPress={onPress}
      style={{
        height: 32,
        paddingHorizontal: 13,
        borderRadius: radius.md,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: selected ? colors.buttonLight : colors.s1,
        borderWidth: 1,
        borderColor: selected ? colors.buttonLight : colors.line,
      }}>
      <AppText variant="chipTitle" style={{ fontWeight: '500', color: selected ? colors.buttonLightText : colors.tx2 }}>
        {name}
      </AppText>
      <AppText variant="chipTitle" style={{ fontWeight: '500', color: selected ? colors.buttonLightText : colors.mu2, opacity: selected ? 0.55 : 1 }}>
        {count}
      </AppText>
    </Pressable>
  );
}

function Dots({ count, current }: { count: number; current: number }) {
  if (count < 2) return null;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: space.xl }}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={{ width: index === current ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: index === current ? colors.tx : colors.s3 }} />
      ))}
    </View>
  );
}

function BoardLoading({ width }: { width: number }) {
  return (
    <View style={{ paddingHorizontal: space.screen, paddingTop: space.lg, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.sm }}>
        {[0, 1, 2].map((pill) => (
          <LoadingSkeleton key={pill} height={32} width={96} radius={16} />
        ))}
      </View>
      {[0, 1, 2].map((card) => (
        <LoadingSkeleton key={card} height={108} width={width} radius={radius.lg} />
      ))}
    </View>
  );
}

