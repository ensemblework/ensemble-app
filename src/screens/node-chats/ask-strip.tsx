import { useMutationState, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { decideKey, usePendingDecisions, type Decision } from '@/api/hub/decisions';
import { settleKey } from '@/api/node/approvals';
import { useLocalAnswers } from '@/api/node/approvals-decide';
import { nodeKeys, useNodeActivity } from '@/api/node/bootstrap';
import type { MessagePage } from '@/api/node/messages-cache';
import type { ChatMessage } from '@/api/node/messages-schema';
import { rereadOpenCards } from '@/api/node/reread-cards';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { ApprovalCard, InStrip } from './approval-card';
import { askLine, stripEntries } from './ask-strip-model';
import type { NodeInfo } from './timeline';

/**
 * One entry of the strip: a question's card, or a run's question that Needs me lists with no card here (opened in Needs
 * me). `sending`: an answer given in the strip is on its way, so its card stays put until Ensemble settles it.
 */
type Item = { key: string; sending: boolean } & ({ message: ChatMessage; decision?: undefined } | { decision: Decision; message?: undefined });

/** The cards whose answer is on its way: a decision's (`decideKey`) or a two-answer card's (`settleKey`). */
function useSendingCards(): ReadonlySet<string> {
  const decided = useMutationState({ filters: { mutationKey: decideKey, status: 'pending' }, select: (mutation) => (mutation.state.variables as { message?: { id?: string } } | undefined)?.message?.id ?? '' });
  const settled = useMutationState({ filters: { mutationKey: settleKey, status: 'pending' }, select: (mutation) => (mutation.state.variables as { message?: { id?: string } } | undefined)?.message?.id ?? '' });
  const key = [...decided, ...settled].filter(Boolean).join(' ');
  return useMemo(() => new Set(key ? key.split(' ') : []), [key]);
}

/**
 * Pinned above the composer while questions wait in this chat (DESIGN_SPEC §5.3, the same on Ensemble Node's web):
 * folded to one line by default, "Needs you", the question, "1 of 3" with arrows, and Answer, which opens the same card
 * inside the strip so the chat keeps its place; the chevron folds it. An answer given there keeps its card, "Sending…",
 * until Ensemble settles it: a failure shows its reason there, a risky allow asks to confirm there; then the strip goes
 * on to the next. It goes once none wait.
 */
export function AskStrip({ asks: loaded, nodes, roomId, meId }: { asks: readonly ChatMessage[]; nodes: ReadonlyMap<string, NodeInfo>; roomId: string; meId: string }) {
  const client = useQueryClient();
  const router = useRouter();
  const activity = useNodeActivity();
  const pending = usePendingDecisions();
  const local = useLocalAnswers((state) => state.byCard);
  const sending = useSendingCards();
  const [open, setOpen] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  // The card the open strip shows (`currentId`): while its answer is on its way it stays, though it reads as answered here.
  const keptId = open && currentId && sending.has(currentId) ? currentId : null;
  const page = client.getQueryData<MessagePage>(nodeKeys.messages(roomId));
  const { cards, decisions, stale } = useMemo(() => {
    const strip = keptId ? Object.fromEntries(Object.entries(local).filter(([id]) => id !== keptId)) : local;
    const withKept = keptId && !loaded.some((row) => row.id === keptId) ? [...loaded, ...(page?.messages.filter((row) => row.id === keptId) ?? [])] : loaded;
    return stripEntries({ loaded: withKept, loadedIds: new Set(page?.messages.map((row) => row.id) ?? []), activity: activity.data, decisions: pending.data, roomId, meId, local: strip });
  }, [loaded, page, activity.data, pending.data, roomId, meId, local, keptId]);
  // A card still open here that Ensemble no longer lists was answered elsewhere: read it again.
  const staleKey = stale.join(' ');
  useEffect(() => {
    for (const id of staleKey ? staleKey.split(' ') : []) rereadOpenCards(client, id);
  }, [client, staleKey]);
  const items: Item[] = [
    ...cards.map((message) => ({ key: message.id, sending: message.id === keptId, message })),
    ...decisions.map((decision) => ({ key: `decision:${decision.id}`, sending: false, decision })),
  ];
  // Once nothing waits it folds again, so the next question arrives folded (set while rendering, as React allows).
  if (!items.length && open) setOpen(false);
  const index = Math.max(0, items.findIndex((row) => row.key === currentId));
  const item = items[index];
  // The open strip names what it shows, so an answer given there keeps it (set while rendering, as React allows).
  if (open && item && item.key !== currentId) setCurrentId(item.key);
  if (!item) return null;
  const shown = item.message ?? null;
  const go = (step: number) => {
    haptics.select();
    setCurrentId(items[(index + step + items.length) % items.length]!.key);
  };
  const line = shown ? askLine(shown) : `The run asks · ${item.decision!.title}`;
  const node = shown?.authorNodeId ? (nodes.get(shown.authorNodeId) ?? null) : null;
  // A run's question with no card here opens in Needs me, which answers it.
  const answer = () => {
    haptics.select();
    if (shown) {
      setCurrentId(item.key);
      setOpen(true);
    } else router.push(`/needs-me/${encodeURIComponent(item.decision!.id)}`);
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
            {item.sending ? 'Sending…' : 'Needs you'}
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
