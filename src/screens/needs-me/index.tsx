import { FlashList } from '@shopify/flash-list';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { ApiError } from '@/api/client';
import { useApply, useDismissedApply } from '@/api/hub/decisions-apply';
import type { NeedsMeCounts, NeedsMeFilter, NeedsMeItem } from '@/api/hub/decisions-list';
import { useSettleNodeCard } from '@/api/hub/decisions-node';
import type { DecisionView } from '@/api/hub/decisions-view';
import { readableInset, useAdaptive } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { pressFeedback } from '@/components/press-feedback';
import { usePullRefresh } from '@/components/pull-refresh';
import { readableContent } from '@/components/readable-column';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { ApplyCard, DecisionCard, NodeCardRow, ObserveCard, WaitingCard } from './cards';
import { useDrafts } from './drafts';
import { openNodeChat } from './open-chat';
import { useAnswer } from './use-answer';
import { useNeedsMe } from './use-needs-me';

/**
 * Needs me (design/03-needs-me/01-needs-me.png, 03-needs-me-clear.png; v3-n1, v3-n3).
 * Slides in over the tabs with the native back button, from Today's banner
 * and bell, the Agents badge and "Needs you" group, and a Node chat. Allow, Reply and Apply work from the list; a request opens
 * its detail. What a node asks (a computer question, a card in its chat) is
 * answered here too, or opens its chat in the app. Filters: All / Approvals /
 * Replies / Apply (pills, and the filter menu in the header on iOS).
 */

const FILTERS: { key: NeedsMeFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'approvals', label: 'Approvals' },
  { key: 'replies', label: 'Replies' },
  { key: 'apply', label: 'Apply' },
];

const EMPTY_FILTER: Record<NeedsMeFilter, string> = {
  all: 'Nothing waits on you.',
  approvals: 'No approvals waiting.',
  replies: 'No questions waiting.',
  apply: 'Nothing waits for Apply.',
};

type Row = NeedsMeItem | { type: 'observe-header'; key: string } | { type: 'observe'; key: string; view: DecisionView };

export function NeedsMeScreen() {
  // iPad: the cards keep a readable width, centred.
  const { width } = useAdaptive();
  const router = useRouter();
  const [filter, setFilter] = useState<NeedsMeFilter>('all');
  const { list, ready, failed, decisionsFailed, refresh } = useNeedsMe(filter);
  const { answer } = useAnswer();
  const settle = useSettleNodeCard();
  const setError = useDrafts((s) => s.setError);
  const apply = useApply();
  const dismiss = useDismissedApply((s) => s.dismiss);
  const notice = useDrafts((s) => s.notice);
  const setNotice = useDrafts((s) => s.setNotice);
  const [applyErrors, setApplyErrors] = useState<Record<string, string>>({});
  const pull = usePullRefresh(refresh);

  const total = list.counts.all;
  // Nothing waits on the person. Requests only someone else answers stay listed under it.
  const clear = ready && !decisionsFailed && total === 0;
  const loading = !ready && total === 0;
  // A filter left on from before would hide the next request that arrives.
  if (total === 0 && filter !== 'all') setFilter('all');

  const rows: Row[] = [
    ...list.items,
    ...(list.observe.length > 0 ? [{ type: 'observe-header' as const, key: 'observe-header' }, ...list.observe.map((view) => ({ type: 'observe' as const, key: `observe:${view.id}`, view }))] : []),
  ];

  function renderRow({ item }: { item: Row }) {
    switch (item.type) {
      case 'decision':
        return (
          <DecisionCard
            view={item.view}
            onAnswer={(input) => answer(item.view, input)}
            onOpen={() => router.push({ pathname: '/needs-me/[id]', params: { id: item.view.id } })}
            onOpenChat={() => item.view.node && openNodeChat(router, item.view.node.roomId, item.view.node.cardId)}
          />
        );
      case 'apply':
        return (
          <ApplyCard
            item={item.item}
            error={applyErrors[item.item.id] ?? null}
            onDismiss={() => dismiss(item.item.id)}
            onApply={() => {
              setApplyErrors((current) => without(current, item.item.id));
              apply.mutateAsync(item.item).then(haptics.success, (error: unknown) => {
                haptics.error();
                setApplyErrors((current) => ({ ...current, [item.item.id]: (error as Error).message || "Couldn't apply that. Try again." }));
              });
            }}
          />
        );
      case 'node':
        return (
          <NodeCardRow
            card={item.card}
            onOpenChat={() => openNodeChat(router, item.card.roomId, item.card.id)}
            onSettle={(decision) => {
              setError(item.card.id, null);
              setNotice(null);
              settle.mutateAsync({ card: item.card, decision }).then(haptics.success, (error: unknown) => {
                if (error instanceof ApiError && error.status === 409) {
                  haptics.warning();
                  setNotice(error.message || 'That was already answered somewhere else.');
                  return;
                }
                haptics.error();
                setError(item.card.id, (error as Error).message || "Couldn't send that. Try again.");
              });
            }}
          />
        );
      case 'waiting':
        return <WaitingCard task={item.task} />;
      case 'observe-header':
        return (
          <AppText variant="section" accessibilityRole="header" style={{ marginHorizontal: space.screen + 2, marginTop: space.xs, marginBottom: 10 }}>
            Only someone else can answer
          </AppText>
        );
      case 'observe':
        return <ObserveCard view={item.view} />;
    }
  }

  const header = (
    <View style={{ paddingBottom: 14 }}>
      <View style={{ paddingHorizontal: space.screen, gap: 3 }}>
        <AppText variant="largeTitle" accessibilityRole="header">
          Needs me
        </AppText>
        {!clear && total > 0 ? (
          <AppText variant="rowPreview">{total} waiting on you</AppText>
        ) : null}
      </View>
      {!clear && total > 0 ? <FilterPills filter={filter} counts={list.counts} onChange={setFilter} /> : null}
      {notice ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Hides this note"
          onPress={() => setNotice(null)}
          style={(state) => [{ marginHorizontal: space.screen, marginTop: space.md, padding: space.md, borderRadius: radius.sm, backgroundColor: colors.s1 }, pressFeedback(state)]}>
          <AppText variant="callout" accessibilityLiveRegion="polite">
            {notice}
          </AppText>
        </Pressable>
      ) : null}
      {failed && ready ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => void refresh()}
          style={(state) => [{ marginHorizontal: space.screen, marginTop: space.md, padding: space.md, borderRadius: radius.sm, backgroundColor: colors.s1 }, pressFeedback(state)]}>
          <AppText variant="callout">{"Some of Needs me couldn't load. Tap to try again."}</AppText>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <>
      {process.env.EXPO_OS === 'ios' && !clear && total > 0 ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu icon="line.3.horizontal.decrease" accessibilityLabel="Filter">
            {FILTERS.map(({ key, label }) => (
              <Stack.Toolbar.MenuAction key={key} isOn={filter === key} onPress={() => setFilter(key)}>
                {`${label} ${list.counts[key]}`}
              </Stack.Toolbar.MenuAction>
            ))}
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      ) : null}

      {clear ? (
        <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={[readableContent, { flexGrow: 1 }]}>
          {header}
          <View style={{ flex: 1, justifyContent: 'center', paddingVertical: 80 }}>
            <EmptyState
              title="All clear"
              body="Your agents are working without you. We’ll tell you here when one needs an answer."
              actionLabel="View agents"
              onAction={() => router.dismissTo('/agents')}
            />
          </View>
          {list.observe.length > 0 ? (
            <View style={{ paddingBottom: 60 }}>
              {renderRow({ item: { type: 'observe-header', key: 'observe-header' } })}
              {list.observe.map((view) => (
                <ObserveCard key={view.id} view={view} />
              ))}
            </View>
          ) : null}
        </ScrollView>
      ) : decisionsFailed && total === 0 ? (
        <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={[readableContent, { flexGrow: 1 }]}>
          <View style={{ paddingHorizontal: space.screen }}>
            <AppText variant="largeTitle">Needs me</AppText>
          </View>
          <View style={{ flex: 1, justifyContent: 'center', paddingBottom: 120 }}>
            <ErrorState title="Couldn't load Needs me" onRetry={() => void refresh()} />
          </View>
        </ScrollView>
      ) : (
        <FlashList
          data={rows}
          keyExtractor={(row) => row.key}
          getItemType={(row) => row.type}
          renderItem={renderRow}
          extraData={applyErrors}
          ListHeaderComponent={header}
          ListEmptyComponent={
            loading ? (
              <View accessibilityLabel="Loading Needs me" style={{ paddingHorizontal: space.screen, gap: space.md }}>
                <LoadingSkeleton height={196} radius={radius.needsCard} />
                <LoadingSkeleton height={196} radius={radius.needsCard} />
              </View>
            ) : (
              <AppText variant="callout" style={{ color: colors.mu, paddingHorizontal: space.screen }}>
                {EMPTY_FILTER[filter]}
              </AppText>
            )
          }
          renderScrollComponent={KeyboardAwareScrollView}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          style={{ backgroundColor: colors.bg }}
          contentContainerStyle={{ paddingBottom: 60, paddingHorizontal: readableInset(width, 0) }}
          refreshControl={<RefreshControl {...pull} />}
        />
      )}
    </>
  );
}

function without(errors: Record<string, string>, id: string): Record<string, string> {
  const next = { ...errors };
  delete next[id];
  return next;
}

function FilterPills({ filter, counts, onChange }: { filter: NeedsMeFilter; counts: NeedsMeCounts; onChange: (filter: NeedsMeFilter) => void }) {
  return (
    <ScrollView
      horizontal
      accessibilityRole="tablist"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.screen, paddingTop: 26 }}>
      {FILTERS.map(({ key, label }) => {
        const on = filter === key;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${label}, ${counts[key]}`}
            onPress={() => onChange(key)}
            hitSlop={{ top: 6, bottom: 6 }}
            style={(state) => [{
              minHeight: 32,
              paddingHorizontal: 13,
              paddingVertical: 5,
              borderRadius: radius.capsule,
              justifyContent: 'center',
              backgroundColor: on ? colors.buttonLight : colors.s1,
              borderWidth: 1,
              borderColor: on ? colors.buttonLight : colors.line,
            }, pressFeedback(state)]}>
            <AppText variant="chipTitle" style={{ fontWeight: '500', color: on ? colors.buttonLightText : colors.tx2 }}>{`${label} ${counts[key]}`}</AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
