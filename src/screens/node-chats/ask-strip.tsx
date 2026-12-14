import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useLocalAnswers } from '@/api/node/approvals-decide';
import { useNodeActivity } from '@/api/node/bootstrap';
import type { ChatMessage } from '@/api/node/messages-schema';
import { rereadOpenCards } from '@/api/node/reread-cards';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { ApprovalCard, InStrip } from './approval-card';
import { askLine, stripEntries, type WaitingRun } from './ask-strip-model';
import type { NodeInfo } from './timeline';

/** One entry of the strip: a question's card, or a run waiting on me with no card here. */
type Item = { key: string; message: ChatMessage; run?: undefined } | { key: string; run: WaitingRun; message?: undefined };

/**
 * Pinned above the composer while questions wait in this chat (DESIGN_SPEC §5.3, the same on Ensemble Node's web):
 * folded to one line by default, "Needs you", the question, "1 of 3" with arrows, and Answer, which opens the same card
 * inside the strip so the chat keeps its place; the chevron folds it. It goes once none wait.
 */
export function AskStrip({ asks: loaded, nodes, roomId, meId }: { asks: readonly ChatMessage[]; nodes: ReadonlyMap<string, NodeInfo>; roomId: string; meId: string }) {
  const client = useQueryClient();
  const router = useRouter();
  const activity = useNodeActivity();
  const local = useLocalAnswers((state) => state.byCard);
  const { cards, runs, stale } = useMemo(() => stripEntries({ loaded, activity: activity.data, roomId, meId, local }), [loaded, activity.data, roomId, meId, local]);
  // A card still open here that Ensemble no longer lists was answered elsewhere: read it again.
  const staleKey = stale.join(' ');
  useEffect(() => {
    for (const id of staleKey ? staleKey.split(' ') : []) rereadOpenCards(client, id);
  }, [client, staleKey]);
  const items: Item[] = [...cards.map((message) => ({ key: message.id, message })), ...runs.map((run) => ({ key: `run:${run.jobId}`, run }))];
  const [open, setOpen] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  // Once nothing waits it folds again, so the next question arrives folded (set while rendering, as React allows).
  if (!items.length && open) setOpen(false);
  const index = Math.max(0, items.findIndex((row) => row.key === currentId));
  const item = items[index];
  if (!item) return null;
  const shown = item.message ?? null;
  const go = (step: number) => {
    haptics.select();
    setCurrentId(items[(index + step + items.length) % items.length]!.key);
  };
  const line = shown ? askLine(shown) : `The run waits for your answer${item.run?.title ? ` · ${item.run.title}` : ''}`;
  const node = shown?.authorNodeId ? (nodes.get(shown.authorNodeId) ?? null) : null;
  // A run's own question is answered in Needs me, which lists it.
  const answer = () => {
    haptics.select();
    if (shown) setOpen(true);
    else router.push('/needs-me');
  };
  const asks = items;
  return (
    <View
      testID="ask-strip"
      style={{
        marginBottom: space.sm,
        borderRadius: radius.pin,
        borderCurve: 'continuous',
        backgroundColor: colors.s1,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.line,
        overflow: 'hidden',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44, paddingLeft: space.md + 2, paddingRight: space.xs }}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.amber }} />
        <Pressable
          onPress={() => (shown ? setOpen(!open) : answer())}
          accessibilityRole="button"
          accessibilityLabel={`Needs you: ${line}`}
          accessibilityState={shown ? { expanded: open } : undefined}
          style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.xs, alignSelf: 'stretch' }}
        >
          <AppText variant="meta" style={{ color: colors.amber, fontWeight: '600' }}>
            Needs you
          </AppText>
          <AppText variant="meta" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
            · {line}
          </AppText>
        </Pressable>
        {asks.length > 1 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable onPress={() => go(-1)} accessibilityRole="button" accessibilityLabel="Previous question" hitSlop={6} style={{ padding: space.xs }}>
              <Icon name="back" size={14} color={colors.mu} />
            </Pressable>
            <AppText variant="meta" style={{ fontVariant: ['tabular-nums'] }}>
              {index + 1} of {asks.length}
            </AppText>
            <Pressable onPress={() => go(1)} accessibilityRole="button" accessibilityLabel="Next question" hitSlop={6} style={{ padding: space.xs }}>
              <Icon name="chevronRight" size={14} color={colors.mu} />
            </Pressable>
          </View>
        ) : null}
        {open && shown ? (
          <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Fold the question" hitSlop={6} style={{ padding: space.sm }}>
            <Icon name="chevronDown" size={15} color={colors.mu} />
          </Pressable>
        ) : (
          <Pressable
            onPress={answer}
            accessibilityRole="button"
            accessibilityLabel={`Answer: ${line}`}
            testID="ask-strip-answer"
            style={({ pressed }) => ({ paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.capsule, backgroundColor: pressed ? colors.s3 : colors.s2 })}
          >
            <AppText variant="meta" style={{ color: colors.amber, fontWeight: '600' }}>
              Answer
            </AppText>
          </Pressable>
        )}
      </View>
      {open && shown ? (
        <ScrollView key={shown.id} style={{ maxHeight: 360 }} contentContainerStyle={{ paddingHorizontal: space.sm, paddingBottom: space.sm }} keyboardShouldPersistTaps="handled">
          <InStrip.Provider value>
            <ApprovalCard card={{ message: shown, state: 'pending' }} node={node} />
          </InStrip.Provider>
        </ScrollView>
      ) : null}
    </View>
  );
}
