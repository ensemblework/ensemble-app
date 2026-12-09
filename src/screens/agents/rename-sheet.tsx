import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, TextInput, View } from 'react-native';

import { useSheetCard } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import { colors, radius, space, type } from '@/theme';
import { haptics } from '@/utils/haptics';

type Props = {
  visible: boolean;
  /** Changes each time the sheet opens, so the field starts from the title then. */
  formKey: number;
  /** The thread's title now. */
  title: string;
  onSave: (title: string) => void;
  onClose: () => void;
};

/**
 * Rename a thread: its title in a field, Cancel and Save. A small card over
 * the screen (Alert's text prompt is iPhone only), on iPhone and Android alike.
 */
export function RenameSheet({ visible, formKey, title, onSave, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <RenameForm key={formKey} title={title} onSave={onSave} onClose={onClose} />
    </Modal>
  );
}

function RenameForm({ title, onSave, onClose }: Omit<Props, 'visible' | 'formKey'>) {
  // iPad: a form sheet's width, centred, not stretched across the screen.
  const card = useSheetCard();
  const [text, setText] = useState(title);
  const next = text.trim();
  const canSave = next.length > 0 && next !== title.trim();
  const save = () => {
    if (!canSave) return;
    haptics.success();
    onSave(next.slice(0, 200));
    onClose();
  };
  return (
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'center', paddingHorizontal: space.xl }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onClose} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.dim }} />
      <View accessibilityViewIsModal style={[{ borderRadius: radius.ask, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line, padding: space.xl, gap: space.lg, borderCurve: 'continuous' }, card]}>
        <AppText variant="headline" accessibilityRole="header">
          Rename thread
        </AppText>
        <TextInput
          autoFocus
          value={text}
          onChangeText={setText}
          onSubmitEditing={save}
          returnKeyType="done"
          selectTextOnFocus
          maxLength={200}
          accessibilityLabel="Thread title"
          placeholder="Thread title"
          placeholderTextColor={colors.mu}
          style={[type.body, { height: 46, paddingHorizontal: space.md, borderRadius: radius.field, backgroundColor: colors.s2, borderWidth: 1, borderColor: colors.line }]}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm }}>
          <Pressable accessibilityRole="button" onPress={onClose} style={{ height: 40, paddingHorizontal: space.lg, borderRadius: radius.capsule, justifyContent: 'center' }}>
            <AppText variant="callout" style={{ color: colors.tx2, fontWeight: '600' }}>
              Cancel
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSave }}
            disabled={!canSave}
            onPress={save}
            style={{ height: 40, paddingHorizontal: space.lg, borderRadius: radius.capsule, justifyContent: 'center', backgroundColor: colors.buttonLight, opacity: canSave ? 1 : 0.4 }}>
            <AppText variant="callout" style={{ color: colors.buttonLightText, fontWeight: '600' }}>
              Save
            </AppText>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
