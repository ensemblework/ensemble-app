import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { useSheetPlacement } from '@/components/popover';
import { colors, radius, space } from '@/theme';

type Props = {
  visible: boolean;
  title: string;
  /** One line under the title (the computer, the task). */
  subtitle?: string;
  /** Above the list, outside the scroll (a search field). */
  header?: ReactNode;
  children: ReactNode;
  /** The bottom button: "Cancel" for a list that closes on a pick, "Done" for controls that change as they go. */
  closeLabel?: 'Cancel' | 'Done';
  onClose: () => void;
  /** How tall it may grow, as a share of the screen. */
  maxHeight?: `${number}%`;
  /** iOS: once the sheet has gone. Open another modal from here: iOS will not present one while this one is still closing. */
  onDismiss?: () => void;
  /** On an iPad, open by the control that opened it (default). `false` for a sheet with a text field: a centred card stays above the keyboard. */
  popover?: boolean;
};

/**
 * A card that comes up over the screen to pick or tune one thing: the model picker, thinking and
 * context, a computer, an earlier run. A plain modal card rather than a native menu, so the same
 * sheet works on iOS, Android and the web preview (as the Agents picker sheet). The dimmed backdrop
 * and the bottom button close it.
 */
export function ChoiceSheet({ visible, title, subtitle, header, children, closeLabel = 'Cancel', onClose, maxHeight = '78%', onDismiss, popover = true }: Props) {
  const insets = useSafeAreaInsets();
  // iPad: a popover by the control that opened it, else a form sheet's width, centred (src/components/popover.ts).
  const placement = useSheetPlacement(visible, { popover });
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onDismiss={onDismiss} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {/* The backdrop sits beside the card, not around it, so each row stays its own button for screen readers. */}
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: placement.popover ? 'transparent' : colors.dim }} />
        <View
          accessibilityViewIsModal
          style={{
            marginHorizontal: space.md,
            marginBottom: insets.bottom + space.md,
            maxHeight,
            borderRadius: radius.ask,
            backgroundColor: colors.s1,
            borderWidth: 1,
            borderColor: colors.line,
            overflow: 'hidden',
            borderCurve: 'continuous',
            ...(placement.popover ?? placement.card),
          }}>
          <View style={{ paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.sm, gap: 2 }}>
            <AppText variant="section" accessibilityRole="header">
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="caption" numberOfLines={2}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
          {header}
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }}>
            {children}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={closeLabel}
            onPress={onClose}
            style={({ pressed }) => ({ height: 54, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
            <AppText variant="headline" style={{ color: closeLabel === 'Done' ? colors.tx : colors.tx2 }}>
              {closeLabel}
            </AppText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/** One row in a choice sheet: an optional leading mark, a title, a detail line and a tick when chosen. */
export function ChoiceRow({
  title,
  detail,
  leading,
  trailing,
  selected,
  disabled,
  first,
  inset,
  onPress,
}: {
  title: string;
  detail?: string | null;
  leading?: ReactNode;
  trailing?: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  /** The first row of its group draws no line above it. */
  first?: boolean;
  /** Indent to line up under a group header's logo. */
  inset?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingLeft: inset ? space.xl + 40 : space.xl,
        paddingRight: space.xl,
        paddingVertical: space.sm,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.line,
        backgroundColor: pressed ? colors.s2 : 'transparent',
        opacity: disabled ? 0.45 : 1,
      })}>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="itemTitle" numberOfLines={1}>
          {title}
        </AppText>
        {detail ? (
          <AppText variant="caption" numberOfLines={3}>
            {detail}
          </AppText>
        ) : null}
      </View>
      {trailing}
      {selected ? <Icon name="check" size={18} color={colors.tx} /> : null}
    </Pressable>
  );
}
