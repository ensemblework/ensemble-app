import { BlurView } from 'expo-blur';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, View, useWindowDimensions } from 'react-native';

import { readableInset } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import type { MessageMenuProps } from './message-menu-types';

/**
 * Long-press menu, drawn from design/04-node/06 and 07: the eight reactions
 * in a bar, the message, and the actions under it, over the blurred chat.
 *
 * The same on every platform, and not `@expo/ui`'s context menu: that needs
 * a SwiftUI host around each bubble, whose height reaches React Native a few
 * frames after layout, so rows in the scrolling chat would be placed by
 * stale heights and drawn over each other.
 */
export function MessageMenu({ children, items, onReact, preview, disabled, align, interactive }: MessageMenuProps) {
  const [menu, setMenu] = useState<ReturnType<MessageMenuProps['items']> | null>(null);
  if (disabled) return <>{children}</>;
  const open = () => setMenu(items());
  const close = () => setMenu(null);
  const run = (task: () => void) => {
    close();
    task();
  };
  const side = align === 'right' ? 'flex-end' : 'flex-start';
  return (
    <>
      <Pressable
        // Full width, so a bubble's own max width is a share of the row, not of itself.
        style={{ alignSelf: 'stretch' }}
        // A bubble with buttons in it is not one element, so each button can be reached.
        accessible={!interactive}
        accessibilityHint="Long press for reactions, reply, copy and more"
        accessibilityActions={[{ name: 'longpress', label: 'Message actions' }]}
        onAccessibilityAction={open}
        delayLongPress={350}
        onLongPress={() => {
          haptics.lift();
          open();
        }}>
        {interactive ? (
          // Under the bubble's own content (so a touch finds its buttons first), read before it.
          <View
            accessible
            accessibilityRole="button"
            accessibilityLabel="Message actions"
            accessibilityHint="Reactions, reply, copy and more"
            onAccessibilityTap={open}
            pointerEvents="none"
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
          />
        ) : null}
        {children}
      </Pressable>
      {/* Only an open menu is mounted: a closed Modal under every bubble of a long chat costs each row. */}
      {menu ? (
        <Modal visible transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
          {/* iPad: the menu stays near the chat's readable column, not the screen's edges. Read only while it is open, not in every bubble. */}
          <MenuColumn>
            {process.env.EXPO_OS === 'ios' ? <BlurView tint="systemUltraThinMaterialDark" intensity={60} style={{ position: 'absolute', inset: 0 }} /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close menu"
              onPress={close}
              style={{ position: 'absolute', inset: 0, backgroundColor: process.env.EXPO_OS === 'ios' ? colors.menuScrim : colors.scrim }}
            />
            <View accessibilityRole="toolbar" style={{ alignSelf: side, flexDirection: 'row', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.capsule, backgroundColor: colors.menuBg }}>
              {menu.reactions.map((reaction) => (
                <Pressable
                  key={reaction.emoji}
                  accessibilityRole="button"
                  accessibilityLabel={`React ${reaction.emoji}`}
                  accessibilityState={{ selected: reaction.mine }}
                  onPress={() => run(() => onReact(reaction.emoji))}
                  style={{ width: 36, height: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: reaction.mine ? colors.segmentOn : 'transparent' }}>
                  <AppText variant="emoji">{reaction.emoji}</AppText>
                </Pressable>
              ))}
            </View>
            <View
              style={{
                alignSelf: side,
                maxWidth: '88%',
                paddingHorizontal: 16,
                paddingVertical: 12,
                borderRadius: radius.xl,
                borderCurve: 'continuous',
                borderBottomRightRadius: preview.mine ? radius.bubbleTail : radius.xl,
                borderBottomLeftRadius: preview.mine ? radius.xl : radius.bubbleTail,
                backgroundColor: preview.mine ? colors.bubbleOwn : colors.bubbleNode,
              }}>
              <AppText variant={preview.mine ? 'ownBubble' : 'nodeBubble'} numberOfLines={4}>
                {preview.text}
              </AppText>
            </View>
            <View style={{ alignSelf: side, width: 236, borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: colors.menuBg, overflow: 'hidden' }}>
              {menu.actions.map((action, index) => (
                <Pressable
                  key={action.key}
                  accessibilityRole="menuitem"
                  onPress={() => run(action.onPress)}
                  style={({ pressed }) => ({
                    height: 48,
                    paddingHorizontal: 18,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderTopWidth: index ? 1 : 0,
                    borderTopColor: colors.line,
                    backgroundColor: pressed ? colors.s3 : 'transparent',
                  })}>
                  <AppText variant="body" style={{ color: action.destructive ? colors.red : colors.tx }}>
                    {action.label}
                  </AppText>
                  <Icon name={action.icon} size={19} color={action.destructive ? colors.red : colors.tx2} />
                </Pressable>
              ))}
            </View>
          </MenuColumn>
        </Modal>
      ) : null}
    </>
  );
}

/**
 * The open menu's column: near the chat's readable column on an iPad, not the screen's edges. It reads
 * the window while the menu is open (not in every bubble), and again when the device turns.
 */
function MenuColumn({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  return <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: readableInset(width, space.lg), gap: 12 }}>{children}</View>;
}
