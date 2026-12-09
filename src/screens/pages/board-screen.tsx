import { useQueryClient } from '@tanstack/react-query';
import { Stack, router } from 'expo-router';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { boardKeys, ENSEMBLE_BOARD_TITLE, ENSEMBLE_COLUMNS, useBoard, useBoards, useCreateCard, useMoveCard, withoutCard, type BoardCard as Card, type BoardColumnView, type BoardView } from '@/api/hub/boards';
import { useLiveJobs, type LiveJob } from '@/api/hub/boards-jobs';
import { ApiError } from '@/api/client';
import { labelColor, useBoardLabels } from '@/api/hub/labels';
import { ENSEMBLE_BOARD_ID } from '@/api/hub/pages-tree';
import { useMe } from '@/api/hub/shell';
import { useAdaptive } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import type { AgentKind } from '@/components/avatar';
import { BoardCard } from '@/components/board-card';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { useHeaderOverlap } from '@/components/header-overlap';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { usePaneWidth } from '@/components/split-view';
import { useAboveTabBar } from '@/components/tab-bar-inset';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';
import { goBackOr } from '@/utils/go-back';

import { ColumnTabs } from './board-column-tabs';
import { boardColumnWidth, columnsInView } from './board-drag';
import { BoardPager, type BoardPagerHandle } from './board-pager';
import { agentOf, shortDueLabel, tagTone } from './format';
import { boardHref, pageHref } from './links';
import { MenuSheet, type MenuItem } from './menu-sheet';
import { PagesSnackbar, showPagesSnackbar } from './pages-snackbar';
import { useStructureActions } from './structure-actions';

/** Column width and gap from the mockup: 325 pt columns, 12 pt apart, the next one peeking. */
const COLUMN = 325;
const GAP = 12;
const IN_PROGRESS = ENSEMBLE_COLUMNS.findIndex((column) => column.id === 'in_progress');
/** What an empty Ensemble board column is for, as on the web board. */
const ENSEMBLE_EMPTY: Record<string, string> = {
  proposed: 'A place for ideas before you commit.',
  todo: 'Ready when you are.',
  in_progress: 'The next task you start will land here.',
  done: 'Finished work lands here.',
};

/**
 * A board, one column per swipe (design/05-pages-and-boards/03-board.png): the Ensemble board
 * (tasks by status) or a custom board (pages in columns). The tabs follow the board and turn it;
 * each card shows exactly one tag. Tap a card to open its page; hold it to drag it to another
 * place or column, or onto the bin at the bottom to delete it (VoiceOver has Move and Delete
 * actions instead). + asks for a title, then adds the card to the column in view. Pushed in the
 * Pages tab: the native back button, never the avatar. Holding the title opens the board's menu.
 */
export function BoardScreen({ boardId }: { boardId: string }) {
  const myself = useMe();
  const name = myself?.name.trim() || 'You';
  const initials = myself?.initials ?? '';
  const picture = myself?.avatar ?? null;
  const board = useBoard(boardId);
  const boards = useBoards();
  const labels = useBoardLabels(boardId);
  const { move } = useMoveCard(boardId, {
    onError: (error) => Alert.alert("Couldn't move the card", error instanceof ApiError ? error.message : 'Check the connection and try again.'),
  });
  const jobs = useLiveJobs();
  const create = useCreateCard(boardId);
  const client = useQueryClient();
  const actions = useStructureActions({
    // This board is being deleted from its own menu: leave it.
    onLeaving: (id) => {
      if (id === boardId) goBackOr('/pages');
    },
  });
  const headerHeight = useHeaderOverlap();
  const bottomInset = useAboveTabBar(0);
  // iPad: whole columns share the pane beside the list (`boardColumnWidth`).
  const paneWidth = usePaneWidth();
  const { split } = useAdaptive();
  const columnWidth = boardColumnWidth(paneWidth, split, { column: COLUMN, gap: GAP, pad: space.screen });
  const inView = columnsInView(paneWidth, columnWidth, GAP, space.screen);

  // The Ensemble board opens on In progress, the work going on now (as in the mockup).
  const [start] = useState(boardId === ENSEMBLE_BOARD_ID ? IN_PROGRESS : 0);
  const [current, setCurrent] = useState(start);
  const [label, setLabel] = useState<string | null>(null);
  const [menu, setMenu] = useState<'boards' | 'filter' | null>(null);
  const [pulling, setPulling] = useState(false);
  const pager = useRef<BoardPagerHandle>(null);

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
  const tabs = useMemo(() => columns.map((column) => ({ id: column.id, name: column.name, count: column.cards.length })), [columns]);
  const page = Math.min(current, Math.max(0, columns.length - 1));

  function show(index: number) {
    setCurrent(index);
    pager.current?.show(index);
  }

  const refetchBoard = board.refetch;
  const refetchLabels = labels.refetch;
  const pull = useCallback(() => {
    setPulling(true);
    void Promise.allSettled([refetchBoard(), refetchLabels()]).finally(() => setPulling(false));
  }, [refetchBoard, refetchLabels]);

  /** + : a title first, then the card is added at the bottom of the column in view. */
  function newCard() {
    const column = columns[page];
    if (!column) return;
    actions.ask({
      title: boardId === ENSEMBLE_BOARD_ID ? 'New task' : 'New card',
      subtitle: `In ${column.name}.`,
      placeholder: 'Title',
      maxLength: 200,
      confirm: 'Add',
      onSubmit: (title) =>
        create
          .mutateAsync({ column, title })
          .then((card) => {
            haptics.success();
            const open = { label: 'Open', run: () => router.push(pageHref(card)) };
            if (card.titled) showPagesSnackbar(`“${title}” added to ${column.name}.`, open);
            else showPagesSnackbar(`Added to ${column.name}, but the title didn't save. Open it to name it.`, open);
          })
          .catch((error: unknown) => {
            haptics.error();
            Alert.alert("Couldn't add the card", error instanceof ApiError ? error.message : 'Check the connection and try again.');
          }),
    });
  }

  // The latest trash action, read through a ref so `deleteCard` (and every card) stays the same.
  const trashPage = useRef(actions.trashPage);
  useLayoutEffect(() => {
    trashPage.current = actions.trashPage;
  });

  /** Dropped on the bin (or VoiceOver's Delete): ask, then off the board at once and to Trash. */
  const deleteCard = useCallback(
    (card: Card) => {
      const key = boardKeys.detail(boardId);
      trashPage.current(
        { id: card.id, kind: card.kind, title: card.title },
        {
          confirmed: () => {
            void client.cancelQueries({ queryKey: key });
            client.setQueryData<BoardView>(key, (view) => (view ? withoutCard(view, card.id) : view));
          },
          failed: () => void client.invalidateQueries({ queryKey: key }),
        },
      );
    },
    [boardId, client],
  );

  const moveCard = useCallback(
    (card: Card, to: BoardColumnView, index: number) => {
      move({ card, to, index });
    },
    [move],
  );

  const me = useMemo((): Me => ({ name, initials, avatar: picture }), [name, initials, picture]);
  const renderCard = useCallback(
    (card: Card, column: BoardColumnView, lifted = false) => {
      const at = columns.findIndex((each) => each.id === column.id);
      const index = column.cards.findIndex((each) => each.id === card.id);
      // VoiceOver can't drag: it gets the same moves as actions.
      const actions = [
        ...(index > 0 ? [{ name: 'up', label: 'Move up' }] : []),
        ...(index >= 0 && index < column.cards.length - 1 ? [{ name: 'down', label: 'Move down' }] : []),
        ...columns.flatMap((each, to) => (to === at ? [] : [{ name: `to:${to}`, label: `Move to ${each.name}` }])),
        { name: 'delete', label: 'Delete' },
      ];
      return (
        <CardView
          card={card}
          job={jobs.data?.get(card.id)}
          me={me}
          done={view?.id === ENSEMBLE_BOARD_ID && column.id === 'done'}
          tone={card.label ? tagTone(labelColor(card.label, labels.data)) : undefined}
          lifted={lifted}
          actions={actions}
          onAction={(action) => {
            if (action === 'up') moveCard(card, column, index - 1);
            else if (action === 'down') moveCard(card, column, index + 1);
            else if (action.startsWith('to:')) {
              const to = columns[Number(action.slice(3))];
              if (to) moveCard(card, to, 0);
            } else if (action === 'delete') deleteCard(card);
          }}
        />
      );
    },
    [columns, jobs.data, me, view?.id, labels.data, moveCard, deleteCard],
  );
  const renderLifted = useCallback((card: Card, column: BoardColumnView) => renderCard(card, column, true), [renderCard]);
  const emptyText = useCallback(
    (column: BoardColumnView) => (label ? `Nothing labelled ${label} here.` : boardId === ENSEMBLE_BOARD_ID ? (ENSEMBLE_EMPTY[column.id] ?? `Nothing in ${column.name}.`) : `Nothing in ${column.name} yet. + adds a card here.`),
    [label, boardId],
  );

  const boardItems: MenuItem[] = [
    { key: ENSEMBLE_BOARD_ID, label: ENSEMBLE_BOARD_TITLE, selected: boardId === ENSEMBLE_BOARD_ID },
    ...(boards.data ?? []).map((each) => ({ key: each.id, label: each.title, selected: each.id === boardId })),
  ];
  const filterItems: MenuItem[] = [{ key: '', label: 'All labels', selected: label === null }, ...labelNames.map((name) => ({ key: name, label: name, selected: label === name }))];

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GlassButton icon="filter" label={label ? `Filtered by ${label}` : 'Filter by label'} onPress={() => setMenu('filter')} />
              <GlassButton icon="add" label={boardId === ENSEMBLE_BOARD_ID ? 'New task' : 'New card'} onPress={newCard} />
            </View>
          ),
        }}
      />
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: headerHeight }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}. Choose another board`}
          accessibilityHint="Hold for the board's menu"
          onPress={() => {
            haptics.tap();
            setMenu('boards');
          }}
          onLongPress={() => {
            haptics.lift();
            actions.boardMenu(boardId, boards.data?.find((each) => each.id === boardId), { here: true });
          }}
          delayLongPress={380}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: space.screen, alignSelf: 'flex-start', minHeight: 44, opacity: pressed ? 0.6 : 1 })}>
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
            <ColumnTabs tabs={tabs} current={page} inView={inView} onSelect={show} />
            <BoardPager
              ref={pager}
              columns={columns}
              columnWidth={columnWidth}
              gap={GAP}
              initial={start}
              onCurrent={setCurrent}
              inViewHint={inView}
              bottomInset={bottomInset}
              refreshing={pulling}
              onRefresh={pull}
              renderCard={renderCard}
              renderLifted={renderLifted}
              emptyText={emptyText}
              onMove={moveCard}
              onDelete={deleteCard}
            />
          </>
        )}
      </View>

      <MenuSheet visible={menu === 'boards'} title="Boards" items={boardItems} onClose={() => setMenu(null)} onSelect={(key) => key !== boardId && router.replace(boardHref(key))} />
      <MenuSheet
        visible={menu === 'filter'}
        title="Show cards labelled"
        items={filterItems}
        onClose={() => setMenu(null)}
        onSelect={(key) => {
          haptics.select();
          setLabel(key || null);
        }}
      />
      <PagesSnackbar />
      {actions.element}
    </>
  );
}

function CardView({ card, job, me, done, tone, lifted, actions, onAction }: { card: Card; job?: LiveJob; me: Me; done: boolean; tone?: ReturnType<typeof tagTone>; lifted: boolean; actions: { name: string; label: string }[]; onAction: (name: string) => void }) {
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
      lifted={lifted}
      accessibilityHint="Opens the page. Hold and drag to move it, or onto the bin to delete it."
      accessibilityActions={actions}
      onAccessibilityAction={(event) => onAction(event.nativeEvent.actionName)}
      onPress={lifted ? undefined : () => router.push(pageHref({ kind: card.kind, id: card.id }))}
    />
  );
}

/** The signed-in person as a card footer draws them: their Ensemble picture, else their initials. */
type Me = { name: string; initials: string; avatar: string | null };

type Footer = { avatar?: { kind: 'person'; initial: string; avatar?: string | null } | { kind: 'agent'; agent: AgentKind }; status?: string; live?: boolean };

/**
 * The card's footer: the agent at work on it, else who has it. The tasks API names no other
 * person on a card (owner is you, an agent, a node or no one), so only you get a face; a node or
 * crew shows by name.
 */
function cardFooter(card: Card, me: Me, job?: LiveJob): Footer | null {
  if (job) {
    const agent = agentOf(`${job.provider ?? ''} ${job.model ?? ''}`);
    const who = agent?.name ?? 'An agent';
    const avatar = agent ? ({ kind: 'agent', agent: agent.kind } as const) : undefined;
    if (job.status === 'queued') return { avatar, status: `${who} is queued` };
    if (job.status === 'waiting_approval') return { avatar, status: `${who} is waiting` };
    return { avatar, status: `${who} is working`, live: true };
  }
  if (card.owner === 'me') return { avatar: { kind: 'person', initial: me.initials, avatar: me.avatar }, status: me.name };
  if (card.owner === 'agent') return { status: 'With an agent' };
  if (card.owner === 'node') return { status: card.assignee ?? 'With a node' };
  return null;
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

