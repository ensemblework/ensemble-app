import type { ReactNode } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, radius } from '@/theme';

function Time({ children }: { children: string }) {
  return (
    <AppText variant="time" style={{ alignSelf: 'flex-end' }}>
      {children}
    </AppText>
  );
}

/** Your message in a Node chat. Peach, sitting on the right. Emoji in the text stay: this is the person's message. */
export function OwnBubble({ text, time }: { text: string; time?: string }) {
  return (
    <View style={{ alignSelf: 'flex-end', maxWidth: '84%', gap: 4 }}>
      <View
        style={{
          backgroundColor: colors.bubbleOwn,
          borderRadius: radius.xl,
          borderBottomRightRadius: radius.bubbleTail,
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderCurve: 'continuous',
        }}>
        <AppText variant="ownBubble" selectable>
          {text}
        </AppText>
      </View>
      {time ? <Time>{time}</Time> : null}
    </View>
  );
}

/** A node speaking. Full width, square on the bottom left. */
export function NodeBubble({ children, time }: { children: ReactNode; time?: string }) {
  return (
    <View style={{ alignSelf: 'stretch', gap: 4 }}>
      <View
        style={{
          backgroundColor: colors.bubbleNode,
          borderRadius: radius.xl,
          borderBottomLeftRadius: radius.bubbleTail,
          paddingHorizontal: 16,
          paddingVertical: 14,
          borderCurve: 'continuous',
        }}>
        {typeof children === 'string' ? (
          <AppText variant="nodeBubble" selectable>
            {children}
          </AppText>
        ) : (
          children
        )}
      </View>
      {time ? <Time>{time}</Time> : null}
    </View>
  );
}

/** An agent thread bubble. `mine` is you, in the neutral grey. */
export function AgentBubble({ children, mine = false }: { children: ReactNode; mine?: boolean }) {
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: mine ? '78%' : '94%' }}>
      <View
        style={{
          backgroundColor: mine ? colors.bubbleAgentOwn : colors.bubbleNode,
          borderRadius: radius.xl,
          borderBottomRightRadius: mine ? radius.bubbleTail : radius.xl,
          borderBottomLeftRadius: mine ? radius.xl : radius.bubbleTail,
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderCurve: 'continuous',
        }}>
        {typeof children === 'string' ? (
          <AppText variant="body" selectable>
            {children}
          </AppText>
        ) : (
          children
        )}
      </View>
    </View>
  );
}
