import { Pressable, View } from 'react-native';

import { withLocalAnswer, type LocalAnswer } from '@/api/node/card-answers';
import { approvalState, messagePreview, type ChatMessage } from '@/api/node/messages-schema';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { cardsIn, type TimelineItem } from './timeline';

/** Owner cards that show something rather than ask (a live session, a device code): never in the strip. */
const SHOWN = new Set(['live', 'device_code']);

/**
 * The questions in this chat that still wait for me, oldest first: my own cards (only their owner answers them)
 * still pending, with what I answered here counted as answered.
 */
export function waitingAsks(items: readonly TimelineItem[], meId: string, local: Readonly<Record<string, LocalAnswer>>): ChatMessage[] {
  return [...cardsIn(items).values()]
    .filter((message) => message.authorAccountId === meId && !message.local && !SHOWN.has(String(message.data.type)))
    .filter((message) => approvalState({ kind: message.kind, data: withLocalAnswer(message.data, local[message.id]) }) === 'pending')
    .sort((a, b) => a.seq - b.seq);
}

/** One line naming a question: its first line, else its title. */
export function askLine(message: ChatMessage): string {
  const title = typeof message.data.title === 'string' ? message.data.title.trim() : '';
  const first = messagePreview(message);
  return first && title && !first.includes(title) ? `${first} · ${title}` : first || title || 'A question for you';
}

/**
 * Pinned above the composer while questions wait in this chat (Ensemble Node's strip, the same on the web): how many
 * need you and the first, and a tap takes the chat to its card, where it is answered. It goes once none wait.
 */
export function AskStrip({ asks, onShow }: { asks: readonly ChatMessage[]; onShow: (messageId: string) => void }) {
  const first = asks[0];
  if (!first) return null;
  const label = asks.length > 1 ? `${asks.length} need you` : 'Needs you';
  return (
    <Pressable
      onPress={() => {
        haptics.select();
        onShow(first.id);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${askLine(first)}. Show the question`}
      testID="ask-strip"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minHeight: 44,
        marginBottom: space.sm,
        paddingLeft: space.md + 2,
        paddingRight: space.md,
        borderRadius: radius.xl,
        borderCurve: 'continuous',
        backgroundColor: pressed ? colors.s2 : colors.s1,
        borderWidth: 1,
        borderColor: colors.amberEdge,
      })}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.amber }} />
      <AppText variant="chipTitle" style={{ color: colors.amber }}>
        {label}
      </AppText>
      <AppText variant="caption" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
        {askLine(first)}
      </AppText>
      <AppText variant="chipTitle" style={{ color: colors.amber }}>
        Answer
      </AppText>
      <Icon name="chevronDown" size={14} color={colors.amber} />
    </Pressable>
  );
}
