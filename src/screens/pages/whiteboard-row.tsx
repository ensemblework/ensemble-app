import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { BOARD_WHITE, useWhiteboardThumbnail, whiteboardTitle, type Whiteboard } from '@/api/hub/whiteboards';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { useInSidebar } from '@/components/split-view';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';
import { relativeTime } from '@/utils/relative-time';

const THUMB_WIDTH = 76;
const THUMB_HEIGHT = 52;

/** "Edited 2h ago · Mira Chen", "Edited Dec 2", or "Empty" for a board nobody has drawn on. */
export function whiteboardSubtitle(board: Pick<Whiteboard, 'updatedAt' | 'updatedBy' | 'elementCount' | 'seq'>, now = new Date()): string {
  if (board.seq === 0 || board.elementCount === 0) return 'Empty';
  const when = relativeTime(board.updatedAt, now);
  const edited = when === 'now' ? 'Edited just now' : /^\d/.test(when) ? `Edited ${when} ago` : `Edited ${when}`;
  return board.updatedBy?.name ? `${edited} · ${board.updatedBy.name}` : edited;
}

/**
 * A whiteboard in the Pages tab's Whiteboards list: its list picture (made by whoever drew last, on the web
 * or here), title, and when it was last changed. Tapping opens it; holding opens its menu.
 */
export function WhiteboardRow({ board, selected = false, onPress, onLongPress }: { board: Whiteboard; selected?: boolean; onPress: () => void; onLongPress?: () => void }) {
  const inSidebar = useInSidebar();
  const thumbnail = useWhiteboardThumbnail(board);
  const title = whiteboardTitle(board);
  const subtitle = whiteboardSubtitle(board);
  const picture = thumbnail.data ?? null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, whiteboard, ${subtitle}`}
      accessibilityHint={onLongPress ? 'Hold for more actions' : undefined}
      accessibilityState={selected ? { selected } : undefined}
      accessibilityActions={onLongPress ? [{ name: 'longpress', label: 'More actions' }] : undefined}
      onAccessibilityAction={onLongPress ? () => onLongPress() : undefined}
      onPress={onPress}
      onLongPress={
        onLongPress
          ? () => {
              haptics.lift();
              onLongPress();
            }
          : undefined
      }
      delayLongPress={380}
      style={({ pressed }) => ({
        minHeight: THUMB_HEIGHT + 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingHorizontal: 4,
        paddingVertical: 7,
        borderRadius: radius.sm,
        borderCurve: 'continuous',
        backgroundColor: selected ? colors.tealSoft : pressed ? colors.s1 : 'transparent',
        opacity: board.archivedAt ? 0.7 : 1,
      })}>
      <View
        style={{
          width: THUMB_WIDTH,
          height: THUMB_HEIGHT,
          borderRadius: radius.xs,
          borderCurve: 'continuous',
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: colors.line,
          // The list picture is the board as stored (light): its own background behind it while it loads.
          backgroundColor: picture ? (board.background ?? BOARD_WHITE) : colors.s1,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        {picture ? (
          <Image source={{ uri: picture }} contentFit="cover" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors transition={120} />
        ) : (
          <Icon name="whiteboard" size={20} color={colors.mu2} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="treeRow" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" numberOfLines={1}>
          {board.archivedAt ? `Archived · ${subtitle}` : subtitle}
        </AppText>
      </View>
      {!inSidebar ? <Icon name="chevronRight" size={12} color={colors.mu2} /> : null}
    </Pressable>
  );
}
