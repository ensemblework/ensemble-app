import { useEffect } from 'react';
import { Pressable, View, type AccessibilityActionEvent, type AccessibilityActionInfo } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { AppText } from '@/components/app-text';
import { Avatar, type AgentKind } from '@/components/avatar';
import { Tag, type TagTone } from '@/components/tag';
import { withHaptic } from '@/components/haptic-press';
import { colors, radius } from '@/theme';

/** A person shows their Ensemble picture when they have one (`avatar`), else their initials. */
type Who = { kind: 'person'; initial: string; avatar?: string | null } | { kind: 'agent'; agent: AgentKind };

type Props = {
  title: string;
  /** At most one tag (a card with no label has none). A second tag is a product bug, not a prop. */
  tag?: string;
  tagTone?: TagTone;
  /**
   * Plain caption, for a card with no one on it ("Done").
   * Ignored when `avatar`, `status` or `date` is set: that row is the footer.
   */
  footer?: string;
  /** 20 pt face on the footer, as on the board. */
  avatar?: Who;
  /** Words beside the avatar, for example "Codex is working". */
  status?: string;
  /** The status is happening now, so the words shimmer. */
  statusLive?: boolean;
  /** Trailing date, for example "Fri". */
  date?: string;
  onPress?: () => void;
  /** Hold the card, for example to move it to another column. */
  onLongPress?: () => void;
  accessibilityHint?: string;
  /** VoiceOver and TalkBack actions, for example "Move to Done" where the board drags cards. */
  accessibilityActions?: readonly AccessibilityActionInfo[];
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
  /** The copy that follows the finger while the card is dragged: a raised surface and edge. */
  lifted?: boolean;
};

/** One card in a board column. */
export function BoardCard({ title, tag, tagTone = 'purple', footer, avatar, status, statusLive = false, date, onPress, onLongPress, accessibilityHint, accessibilityActions, onAccessibilityAction, lifted = false }: Props) {
  const structured = avatar !== undefined || status !== undefined || date !== undefined;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={accessibilityHint}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      onPress={withHaptic(onPress)}
      onLongPress={onLongPress}
      delayLongPress={350}
      disabled={!onPress && !onLongPress}
      style={({ pressed }) => ({
        backgroundColor: lifted || pressed ? colors.s2 : colors.s1,
        borderWidth: 1,
        borderColor: lifted ? colors.glassLine : colors.line,
        borderRadius: radius.lg,
        paddingHorizontal: 15,
        paddingVertical: 14,
        gap: 10,
        borderCurve: 'continuous',
      })}>
      <AppText variant="nodeBubble" style={{ fontWeight: '600' }}>
        {title}
      </AppText>
      {tag ? <Tag label={tag} tone={tagTone} /> : null}
      {structured ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {avatar ? <Avatar {...avatar} size={20} /> : null}
          {status ? (
            <View style={{ flex: 1 }}>
              {statusLive ? <LiveStatus text={status} /> : <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '500' }}>{status}</AppText>}
            </View>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {date ? <AppText variant="caption">{date}</AppText> : null}
        </View>
      ) : footer ? (
        <AppText variant="caption">{footer}</AppText>
      ) : null}
    </Pressable>
  );
}

/** "Codex is working": the words breathe, the way the board mockup shimmers them. */
function LiveStatus({ text }: { text: string }) {
  const opacity = useSharedValue(0.45);
  useEffect(() => {
    opacity.set(withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.ease) }), -1, true));
  }, [opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View style={[{ flexShrink: 1 }, pulse]}>
      <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '500', color: colors.tx }}>
        {text}
      </AppText>
    </Animated.View>
  );
}
