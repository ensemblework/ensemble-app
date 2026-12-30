import { FlashList } from '@shopify/flash-list';
import { router, Stack } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { useRoutines } from '@/api/hub/routines';
import { useRuns } from '@/api/hub/runs';
import { clockTime, groupByDay, matchesFilter, routineRow, runRow, type RunFilter, type RunRow } from '@/api/hub/runs-view';
import { readableInset } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { headerRightButtons } from '@/components/header-buttons';
import { LoadingRows } from '@/components/loading-skeleton';
import { usePullRefresh } from '@/components/pull-refresh';
import { usePaneWidth } from '@/components/split-view';
import { colors, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { RUN_STATE_LABEL, RunStatusMark } from './run-status';
import { FoldHeader } from './fold-section';
import { daySummary } from './more-model';
import { FilterPills, ScreenTitle, SearchField, StateBlock } from './ui';

const FILTERS: { value: RunFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'agents', label: 'Agents' },
  { value: 'routines', label: 'Routines' },
  { value: 'cloud', label: 'Cloud' },
];

type Item = { type: 'header'; key: string; title: string; count: number; open: boolean; summary: string } | { type: 'row'; key: string; row: RunRow };

/**
 * Runs, from design/06-more/02-runs.png: every agent run, newest first, by
 * day, with each routine's latest run beside them. Filters: All, Agents (on a
 * computer), Routines, Cloud (Ensemble's own runner). Search filters the
 * loaded runs by title. More runs load at the end of the list.
 */
export function RunsScreen() {
  // iPad: the list keeps a readable width, centred in the pane beside More.
  const paneWidth = usePaneWidth();
  const runs = useRuns();
  const routines = useRoutines();
  const [filter, setFilter] = useState<RunFilter>('all');
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  // Day groups fold with a tap on their label, for this visit (days move on, so they are not kept).
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set());
  const toggleDay = useCallback((title: string) => {
    setFolded((current) => {
      const next = new Set(current);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  }, []);

  const items = useMemo<Item[]>(() => {
    if (!runs.data) return [];
    // Pages are fetched by offset, so a refetch after a new run can repeat one: keep the first of each.
    const seen = new Set<string>();
    const rows = runs.data.pages
      .flatMap((page) => page.runs)
      .filter((run) => (seen.has(run.id) ? false : (seen.add(run.id), true)))
      .map((run) => runRow(run));
    const routineRows = (routines.data?.routines ?? []).map(routineRow).filter((row): row is RunRow => row !== null);
    const shown = [...rows, ...routineRows].filter((row) => matchesFilter(row, filter, query));
    // A search shows every match, folded days included.
    const searchingNow = query.trim().length > 0;
    return groupByDay(shown).flatMap((group) => {
      const open = searchingNow || !folded.has(group.title);
      return [
        { type: 'header' as const, key: `h-${group.title}`, title: group.title, count: group.rows.length, open, summary: daySummary(group.rows) },
        ...(open ? group.rows.map((row) => ({ type: 'row' as const, key: row.key, row })) : []),
      ];
    });
  }, [runs.data, routines.data, filter, query, folded]);

  const pull = usePullRefresh(() => Promise.allSettled([runs.refetch(), routines.refetch()]));

  const header = (
    <View style={{ gap: space.lg, paddingBottom: space.xs }}>
      <ScreenTitle title="Runs" />
      <FilterPills options={FILTERS} value={filter} onChange={setFilter} />
      {searching ? (
        <View style={{ paddingHorizontal: space.screen }}>
          <SearchField autoFocus value={query} onChangeText={setQuery} placeholder="Search runs" />
        </View>
      ) : null}
    </View>
  );

  return (
    <>
      <Stack.Screen
        options={{
          ...headerRightButtons(() => (
            <GlassButton
              icon={searching ? 'close' : 'search'}
              label={searching ? 'Close search' : 'Search runs'}
              onPress={() => {
                if (searching) setQuery('');
                setSearching(!searching);
              }}
            />
          )),
        }}
      />
      <FlashList
        data={items}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.type}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={{ paddingBottom: 60, paddingHorizontal: readableInset(paneWidth, 0) }}
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl {...pull} />}
        ListHeaderComponent={header}
        ListEmptyComponent={<RunsState loading={runs.isPending} failed={runs.isError} filtered={filter !== 'all' || query.length > 0} onRetry={() => void runs.refetch()} />}
        ListFooterComponent={runs.isFetchingNextPage ? <View style={{ padding: space.screen }}><LoadingRows /></View> : null}
        onEndReached={() => {
          if (runs.hasNextPage && !runs.isFetchingNextPage) void runs.fetchNextPage();
        }}
        renderItem={({ item }) =>
          item.type === 'header' ? (
            <View style={{ paddingHorizontal: space.screen }}>
              <FoldHeader title={item.title} open={item.open} onToggle={() => toggleDay(item.title)} note={String(item.count)} summary={item.summary} style={{ marginTop: space.md }} />
            </View>
          ) : (
            <RunRowView row={item.row} />
          )
        }
      />
    </>
  );
}

function RunsState({ loading, failed, filtered, onRetry }: { loading: boolean; failed: boolean; filtered: boolean; onRetry: () => void }) {
  if (loading) {
    return (
      <View style={{ padding: space.screen, paddingTop: space.xxl }}>
        <LoadingRows />
      </View>
    );
  }
  if (failed) {
    return (
      <StateBlock>
        <ErrorState title="Couldn't load runs" onRetry={onRetry} />
      </StateBlock>
    );
  }
  return (
    <StateBlock>
      {filtered ? (
        <EmptyState title="Nothing here" body="No runs match. Try another filter." />
      ) : (
        <EmptyState title="No runs yet" body="Agent runs and routines show here as they start." />
      )}
    </StateBlock>
  );
}

function RunRowView({ row }: { row: RunRow }) {
  const time = clockTime(row.at);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.title}, ${RUN_STATE_LABEL[row.state]}, ${row.subtitle}, ${time}`}
      onPress={() => {
        haptics.tap();
        router.push(row.href);
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        minHeight: 62,
        paddingVertical: space.xs,
        paddingHorizontal: space.screen + 2,
        backgroundColor: pressed ? colors.s1 : 'transparent',
      })}>
      <Avatar kind="agent" agent={row.agent} size={34} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="listLabel" style={{ color: colors.tx }} numberOfLines={1}>
          {row.title}
        </AppText>
        <AppText variant="meta" style={{ color: colors.mu }} numberOfLines={1}>
          {row.subtitle}
        </AppText>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 5 }}>
        <AppText variant="caption" style={{ color: colors.mu2, fontVariant: ['tabular-nums'] }}>{time}</AppText>
        <RunStatusMark state={row.state} size={16} />
      </View>
    </Pressable>
  );
}
