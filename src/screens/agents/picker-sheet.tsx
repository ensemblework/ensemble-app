import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { useSheetPlacement } from '@/components/popover';
import { colors, radius, space } from '@/theme';

export type PickerOption = {
  key: string;
  label: string;
  detail?: string;
  leading?: ReactNode;
  disabled?: boolean;
};

type Props = {
  visible: boolean;
  title: string;
  options: readonly PickerOption[];
  selectedKey?: string | null;
  /** Shown when there is nothing to pick (no computers, no folders). */
  empty?: string;
  onPick: (key: string) => void;
  onClose: () => void;
};

/**
 * A short list to pick one thing from, over the screen: the computer on
 * Agents home, the repository and agent in New thread, the thread menu.
 * A plain list rather than a native menu so the same sheet works on iOS,
 * Android and the web preview.
 */
export function PickerSheet({ visible, title, options, selectedKey, empty, onPick, onClose }: Props) {
  const insets = useSafeAreaInsets();
  // iPad: a popover by the control that opened it, else a form sheet's width, centred (src/components/popover.ts).
  const placement = useSheetPlacement(visible);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {/* The dimmed backdrop closes the sheet. It sits beside the sheet, not around it, so each option stays its own button for screen readers. */}
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: placement.popover ? 'transparent' : colors.dim }} />
        <View
          accessibilityViewIsModal
          style={{
            marginHorizontal: space.md,
            marginBottom: insets.bottom + space.md,
            maxHeight: '70%',
            borderRadius: radius.ask,
            backgroundColor: colors.s1,
            borderWidth: 1,
            borderColor: colors.line,
            overflow: 'hidden',
            borderCurve: 'continuous',
            ...(placement.popover ?? placement.card),
          }}>
          <AppText variant="section" accessibilityRole="header" style={{ paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.sm }}>
            {title}
          </AppText>
          <ScrollView>
            {options.length === 0 && empty ? (
              <AppText variant="callout" style={{ paddingHorizontal: space.xl, paddingBottom: space.xl, color: colors.mu }}>
                {empty}
              </AppText>
            ) : null}
            {options.map((option, index) => {
              const selected = option.key === selectedKey;
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  accessibilityLabel={option.detail ? `${option.label}, ${option.detail}` : option.label}
                  accessibilityState={{ selected, disabled: option.disabled }}
                  disabled={option.disabled}
                  onPress={() => {
                    onPick(option.key);
                    onClose();
                  }}
                  style={({ pressed }) => ({
                    minHeight: 54,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space.md,
                    paddingHorizontal: space.xl,
                    paddingVertical: space.sm,
                    borderTopWidth: index === 0 ? 0 : 1,
                    borderTopColor: colors.line,
                    backgroundColor: pressed ? colors.s2 : 'transparent',
                    opacity: option.disabled ? 0.45 : 1,
                  })}>
                  {option.leading}
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="headline" numberOfLines={1}>
                      {option.label}
                    </AppText>
                    {option.detail ? (
                      <AppText variant="meta" numberOfLines={1}>
                        {option.detail}
                      </AppText>
                    ) : null}
                  </View>
                  {selected ? <Icon name="check" size={18} color={colors.tx} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            onPress={onClose}
            style={{ height: 54, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: colors.line }}>
            <AppText variant="headline" style={{ color: colors.tx2 }}>
              Cancel
            </AppText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
