import { useCallback, useState } from 'react';
import { ActionSheetIOS, Dimensions, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { adaptiveFor, readableInset, useAdaptive } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import { useSheetPlacement } from '@/components/popover';
import { colors, radius, size, space } from '@/theme';

export type SheetOption = { label: string; destructive?: boolean; onPress: () => void };
export type SheetRequest = { title?: string; message?: string; options: SheetOption[] };

/**
 * A short list of choices: the system action sheet on iPhone, and a sheet
 * drawn to match it on Android and in the web preview. Render `element` once
 * in the screen.
 */
export function useActionSheet() {
  const [request, setRequest] = useState<SheetRequest | null>(null);
  const show = useCallback((next: SheetRequest) => {
    // iPad: the drawn sheet, as a popover by what was touched (an action sheet anchored to a touched view
    // could crash if React Native drew that view without a native view of its own).
    const { width, height } = Dimensions.get('window');
    if (process.env.EXPO_OS === 'ios' && !adaptiveFor(width, height).split) {
      const labels = next.options.map((option) => option.label);
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: next.title,
          message: next.message,
          options: [...labels, 'Cancel'],
          cancelButtonIndex: labels.length,
          destructiveButtonIndex: next.options.flatMap((option, index) => (option.destructive ? [index] : [])),
          userInterfaceStyle: 'dark',
        },
        (index) => {
          if (index < labels.length) next.options[index]?.onPress();
        },
      );
      return;
    }
    setRequest(next);
  }, []);
  const element = <Sheet request={request} onClose={() => setRequest(null)} />;
  return { show, element };
}

function Sheet({ request, onClose }: { request: SheetRequest | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  // iPad: a popover by what was touched, else a form sheet's width, centred (src/components/popover.ts).
  const { width } = useAdaptive();
  const { popover } = useSheetPlacement(Boolean(request));
  return (
    <Modal visible={Boolean(request)} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', padding: space.sm, paddingHorizontal: readableInset(width, space.sm, size.form), paddingBottom: insets.bottom + space.sm, gap: space.sm }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onClose} style={{ position: 'absolute', inset: 0, backgroundColor: popover ? 'transparent' : colors.scrim }} />
        <View style={[{ borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: colors.menuBg, overflow: 'hidden' }, popover]}>
          {request?.title || request?.message ? (
            <View style={{ padding: space.lg, alignItems: 'center', gap: 2, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              {request.title ? (
                <AppText variant="chipTitle" numberOfLines={1}>
                  {request.title}
                </AppText>
              ) : null}
              {request.message ? <AppText variant="caption">{request.message}</AppText> : null}
            </View>
          ) : null}
          {request?.options.map((option, index) => (
            <Pressable
              key={`${index}-${option.label}`}
              accessibilityRole="button"
              onPress={() => {
                onClose();
                option.onPress();
              }}
              style={({ pressed }) => ({ height: 54, paddingHorizontal: space.lg, alignItems: 'center', justifyContent: 'center', borderTopWidth: index ? 1 : 0, borderTopColor: colors.line, backgroundColor: pressed ? colors.s3 : 'transparent' })}>
              <AppText variant="body" numberOfLines={1} style={{ color: option.destructive ? colors.red : colors.blue }}>
                {option.label}
              </AppText>
            </Pressable>
          ))}
        </View>
        {popover ? null : (
          <Pressable accessibilityRole="button" onPress={onClose} style={{ height: 56, borderRadius: radius.xl, backgroundColor: colors.menuBg, alignItems: 'center', justifyContent: 'center' }}>
            <AppText variant="headline" style={{ color: colors.blue }}>
              Cancel
            </AppText>
          </Pressable>
        )}
      </View>
    </Modal>
  );
}
