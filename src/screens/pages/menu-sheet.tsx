import { useCallback, useEffect, useRef } from 'react';
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { readableInset } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { useSheetPlacement } from '@/components/popover';
import { colors, radius, size, space } from '@/theme';
import { haptics } from '@/utils/haptics';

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
 *
 * On iOS the choice runs once the sheet has gone (`onDismiss`): an Alert or another sheet
 * presented while this one fades out would not show.
 */
export function MenuSheet({ visible, title, items, onSelect, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  // iPad: a popover by the control that opened it (no Cancel: a tap outside closes it, as on iPad),
  // else a form sheet's width, centred (src/components/popover.ts).
  const placement = useSheetPlacement(visible);
  const side = readableInset(width, 10, size.form);
  const frame = placement.popover ?? { left: side, right: side, bottom: insets.bottom + space.sm };
  const picked = useRef<string | null>(null);
  const latestSelect = useRef(onSelect);
  useEffect(() => {
    latestSelect.current = onSelect;
  });

  const runPicked = useCallback(() => {
    const key = picked.current;
    picked.current = null;
    if (key !== null) latestSelect.current(key);
  }, []);
  // In case `onDismiss` never comes: run it once the fade is surely over.
  useEffect(() => {
    if (visible || picked.current === null) return;
    const timer = setTimeout(runPicked, 600);
    return () => clearTimeout(timer);
  }, [visible, runPicked]);

  function pick(key: string) {
    haptics.select();
    if (process.env.EXPO_OS !== 'ios') {
      onClose();
      onSelect(key);
      return;
    }
    picked.current = key;
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onDismiss={runPicked} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1 }}>
        <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.bg, opacity: placement.popover ? 0 : 0.6 }} />
      </Pressable>
      <View style={[{ position: 'absolute', gap: space.sm }, frame]}>
        <View style={{ maxHeight: placement.popover ? '100%' : height * 0.6, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.s3, overflow: 'hidden' }}>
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
                onPress={() => pick(item.key)}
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
                <AppText variant="sheetItem" style={{ flex: 1, color: item.destructive ? colors.red : colors.tx }} numberOfLines={2}>
                  {item.label}
                </AppText>
                {item.selected ? <Icon name="check" size={18} color={colors.blue} /> : item.icon ? <Icon name={item.icon} size={20} color={item.destructive ? colors.red : colors.blue} /> : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
        {placement.popover ? null : (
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
            <AppText variant="sheetItem" style={{ fontWeight: '600', color: colors.blue }}>
              Cancel
            </AppText>
          </Pressable>
        )}
      </View>
    </Modal>
  );
}
