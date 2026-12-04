import { Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, radius, space } from '@/theme';

export type MenuItem = {
  key: string;
  label: string;
  icon?: IconName;
  /** A tick: the current board, block style or mark. */
  selected?: boolean;
  destructive?: boolean;
};

type Props = {
  visible: boolean;
  title?: string;
  items: readonly MenuItem[];
  onSelect: (key: string) => void;
  onClose: () => void;
};

/**
 * A list of choices from the bottom of the screen, drawn like the native action sheet in
 * design/source/html/v3-f4-native-action-sheet.html (rounded group, Cancel apart). Used for the
 * board switcher, the page's ••• menu, block styles and moving a card. Works the same on iOS,
 * Android and the web preview, where native menus are not drawn or hold only three buttons.
 */
export function MenuSheet({ visible, title, items, onSelect, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1 }}>
        <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.bg, opacity: 0.6 }} />
      </Pressable>
      <View style={{ position: 'absolute', left: 10, right: 10, bottom: insets.bottom + space.sm, gap: space.sm }}>
        <View style={{ maxHeight: height * 0.6, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.s3, overflow: 'hidden' }}>
          {title ? (
            <View style={{ paddingHorizontal: space.lg, paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <AppText variant="meta" style={{ textAlign: 'center' }}>
                {title}
              </AppText>
            </View>
          ) : null}
          <ScrollView bounces={false}>
            {items.map((item, index) => (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected: item.selected }}
                onPress={() => {
                  onClose();
                  onSelect(item.key);
                }}
                style={({ pressed }) => ({
                  minHeight: 56,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.md,
                  paddingHorizontal: space.lg + 2,
                  borderTopWidth: index === 0 ? 0 : 1,
                  borderTopColor: colors.line,
                  backgroundColor: pressed ? colors.s2 : 'transparent',
                })}>
                <AppText variant="body" style={{ flex: 1, fontSize: 17, color: item.destructive ? colors.red : colors.tx }} numberOfLines={2}>
                  {item.label}
                </AppText>
                {item.selected ? <Icon name="check" size={18} color={colors.blue} /> : item.icon ? <Icon name={item.icon} size={20} color={colors.blue} /> : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={({ pressed }) => ({
            height: 56,
            borderRadius: radius.md,
            borderCurve: 'continuous',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? colors.s2 : colors.s3,
          })}>
          <AppText variant="body" style={{ fontSize: 17, fontWeight: '600', color: colors.blue }}>
            Cancel
          </AppText>
        </Pressable>
      </View>
    </Modal>
  );
}
