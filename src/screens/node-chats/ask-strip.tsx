import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { ChatMessage } from '@/api/node/messages-schema';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { ApprovalCard, InStrip } from './approval-card';
import { askLine } from './ask-strip-model';
import type { NodeInfo } from './timeline';

/**
 * Pinned above the composer while questions wait in this chat (DESIGN_SPEC §5.3, the same on Ensemble Node's web):
 * folded to one line by default, "Needs you", the question, "1 of 3" with arrows, and Answer, which opens the same card
 * inside the strip so the chat keeps its place; the chevron folds it. It goes once none wait.
 */
export function AskStrip({ asks, nodes }: { asks: readonly ChatMessage[]; nodes: ReadonlyMap<string, NodeInfo> }) {
  const [open, setOpen] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const index = Math.max(0, asks.findIndex((row) => row.id === currentId));
  const shown = asks[index];
  if (!shown) return null;
  const go = (step: number) => {
    haptics.select();
    setCurrentId(asks[(index + step + asks.length) % asks.length]!.id);
  };
  const line = askLine(shown);
  const node = shown.authorNodeId ? (nodes.get(shown.authorNodeId) ?? null) : null;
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
          onPress={() => setOpen(!open)}
          accessibilityRole="button"
          accessibilityLabel={`Needs you: ${line}`}
          accessibilityState={{ expanded: open }}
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
        {open ? (
          <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Fold the question" hitSlop={6} style={{ padding: space.sm }}>
            <Icon name="chevronDown" size={15} color={colors.mu} />
          </Pressable>
        ) : (
          <Pressable
            onPress={() => {
              haptics.select();
              setOpen(true);
            }}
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
      {open ? (
        <ScrollView key={shown.id} style={{ maxHeight: 360 }} contentContainerStyle={{ paddingHorizontal: space.sm, paddingBottom: space.sm }} keyboardShouldPersistTaps="handled">
          <InStrip.Provider value>
            <ApprovalCard card={{ message: shown, state: 'pending' }} node={node} />
          </InStrip.Provider>
        </ScrollView>
      ) : null}
    </View>
  );
}
