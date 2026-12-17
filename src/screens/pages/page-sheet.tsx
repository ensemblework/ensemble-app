import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { useSheetPlacement } from '@/components/popover';
import { colors, radius, space } from '@/theme';

type Props = {
  visible: boolean;
  title: string;
  /** Under the title: what the sheet does. */
  subtitle?: string;
  onClose: () => void;
  /** A Close (x) in the corner, for a sheet without a Cancel of its own (docs/SYSTEM_DESIGN.md §3). */
  closeButton?: boolean;
  /** On an iPad, open by the control that opened it (default). `false` for a sheet with a text field: a centred card stays above the keyboard. */
  popover?: boolean;
  children: ReactNode;
};

/**
 * A sheet from the bottom of the page (the due date's calendar, Insert a block
 * with the keyboard down), drawn like the page's other menus (`menu-sheet.tsx`): the page dims
 * behind it and a tap there closes it, as do its Cancel or Close (x) and Android's back.
 */
export function PageSheet({ visible, title, subtitle, onClose, closeButton = false, popover = true, children }: Props) {
  const insets = useSafeAreaInsets();
  // iPad: a popover by the control that opened it, else a form sheet's width, centred (src/components/popover.ts).
  const placement = useSheetPlacement(visible, { popover });
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: placement.popover ? 'transparent' : colors.dim }} />
        <View
          accessibilityViewIsModal
          style={{
            marginHorizontal: space.sm,
            marginBottom: insets.bottom + space.sm,
            borderRadius: radius.xl,
            borderCurve: 'continuous',
            backgroundColor: colors.s2,
            borderWidth: 1,
            borderColor: colors.glassLine,
            overflow: 'hidden',
            ...(placement.popover ?? placement.card),
          }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingLeft: space.lg + 2, paddingRight: space.md, paddingTop: space.lg, paddingBottom: space.sm }}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="headline" accessibilityRole="header">
                {title}
              </AppText>
              {subtitle ? <AppText variant="caption">{subtitle}</AppText> : null}
            </View>
            {closeButton ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={8}
                onPress={onClose}
                style={({ pressed }) => ({ width: 30, height: 30, borderRadius: radius.capsule, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.s3 : colors.s1 })}>
                <Icon name="close" size={14} color={colors.tx2} />
              </Pressable>
            ) : null}
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A full-width button at the foot of a sheet. */
export function SheetButton({ label, onPress, primary = false, disabled = false, leading }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean; leading?: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        height: 48,
        flexDirection: 'row',
        gap: space.sm,
        borderRadius: radius.capsule,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: primary ? colors.buttonLight : pressed ? colors.s3 : colors.s1,
        opacity: disabled && !leading ? 0.5 : pressed && primary ? 0.85 : 1,
      })}>
      {leading}
      <AppText variant="button" style={{ color: primary ? colors.buttonLightText : colors.tx }}>
        {label}
      </AppText>
    </Pressable>
  );
}
