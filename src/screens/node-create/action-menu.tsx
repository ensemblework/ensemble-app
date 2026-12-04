import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, radius, space } from '@/theme';

export type MenuItem = {
  key: string;
  label: string;
  icon?: IconName;
  /** Red, for Remove and Delete. */
  destructive?: boolean;
  /** A tick: the current choice in a picker menu. */
  checked?: boolean;
  onPress: () => void;
};

export type MenuGroup = { key: string; title?: string; items: readonly MenuItem[] };

export type ActionMenuProps = {
  /** What is drawn to open the menu (a ••• button, a model field). */
  children: ReactNode;
  /** Read by VoiceOver for the trigger. */
  label: string;
  groups: readonly MenuGroup[];
  /** Fill the width (a row or a field), not just the trigger's own size (a ••• button). */
  stretch?: boolean;
};

/**
 * A menu that opens from a control (`.menu4` in the member actions mockup).
 * iOS uses the native SwiftUI menu from `@expo/ui` (`action-menu.ios.tsx`).
 * Android and the web preview use this drawn menu.
 */
export function ActionMenu({ children, label, groups }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const choose = (item: MenuItem) => {
    setOpen(false);
    item.onPress();
  };
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={() => setOpen(true)}>
        {children}
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'center', padding: space.screen }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={() => setOpen(false)} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.bg, opacity: 0.55 }} />
          <View style={{ alignSelf: 'flex-end', width: 240, maxHeight: '80%', borderRadius: radius.xl, backgroundColor: colors.s3, overflow: 'hidden' }}>
            <ScrollView bounces={false}>
              {groups.map((group, groupIndex) => (
                <View key={group.key} style={groupIndex > 0 ? { borderTopWidth: 6, borderTopColor: colors.s2 } : null}>
                  {group.title ? (
                    <AppText variant="caption" style={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: 4 }}>
                      {group.title}
                    </AppText>
                  ) : null}
                  {group.items.map((item, index) => {
                    const tint = item.destructive ? colors.red : colors.tx;
                    return (
                      <Pressable
                        key={item.key}
                        accessibilityRole="menuitem"
                        accessibilityLabel={item.label}
                        accessibilityState={{ selected: Boolean(item.checked) }}
                        onPress={() => choose(item)}
                        style={({ pressed }) => ({
                          minHeight: 48,
                          paddingHorizontal: 18,
                          paddingVertical: 10,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: space.md,
                          backgroundColor: pressed ? colors.s2 : 'transparent',
                          borderTopWidth: index > 0 ? 1 : 0,
                          borderTopColor: colors.line,
                        })}>
                        {item.icon ? <Icon name={item.icon} size={18} color={item.destructive ? colors.red : colors.tx2} /> : null}
                        <AppText variant="body" style={{ flex: 1, color: tint }} numberOfLines={2}>
                          {item.label}
                        </AppText>
                        {item.checked ? <Icon name="check" size={16} color={colors.tx} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}
