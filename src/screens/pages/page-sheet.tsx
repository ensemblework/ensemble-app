import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { colors, radius, space } from '@/theme';

type Props = {
  visible: boolean;
  title: string;
  /** Under the title: what the sheet does. */
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
};

/**
 * A sheet from the bottom of the page (the due date's calendar, Hand off to an agent), drawn like
 * the page's other menus (`menu-sheet.tsx`): the page dims behind it and a tap there closes it.
 */
export function PageSheet({ visible, title, subtitle, onClose, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.dim }} />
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
          }}>
          <View style={{ paddingHorizontal: space.lg + 2, paddingTop: space.lg, paddingBottom: space.sm, gap: 2 }}>
            <AppText variant="headline" accessibilityRole="header">
              {title}
            </AppText>
            {subtitle ? <AppText variant="caption">{subtitle}</AppText> : null}
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A full-width button at the foot of a sheet. */
export function SheetButton({ label, onPress, primary = false, disabled = false }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        height: 48,
        borderRadius: radius.capsule,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: primary ? colors.buttonLight : pressed ? colors.s3 : colors.s1,
        opacity: disabled ? 0.5 : pressed && primary ? 0.85 : 1,
      })}>
      <AppText variant="button" style={{ color: primary ? colors.buttonLightText : colors.tx }}>
        {label}
      </AppText>
    </Pressable>
  );
}
