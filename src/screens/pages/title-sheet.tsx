import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { colors, radius, space, type } from '@/theme';

import { PageSheet, SheetButton } from './page-sheet';

export type TitleRequest = {
  /** "New page", "Rename board"… */
  title: string;
  subtitle?: string;
  placeholder: string;
  /** What is in the field when it opens (a rename). */
  initial?: string;
  /** The server's longest name (a board's is 120, a page's 200). */
  maxLength?: number;
  /** The button that saves: "Create", "Add", "Rename". */
  confirm: string;
  onSubmit: (value: string) => void;
};

/**
 * Asks for a name before making or renaming something in Pages (a page, a board, a project, a
 * card): the keyboard comes up with the field, Return or the button saves, Cancel, a tap outside
 * or Android's back closes it. Nothing is made until a name is given.
 */
export function TitleSheet({ request, onClose }: { request: TitleRequest | null; onClose: () => void }) {
  const [value, setValue] = useState('');
  // A new request starts from its own text (a rename's current name), set while rendering.
  const [shown, setShown] = useState<TitleRequest | null>(null);
  // While it fades out it keeps the words it had.
  const [last, setLast] = useState<TitleRequest | null>(null);
  if (request !== shown) {
    setShown(request);
    if (request) {
      setValue(request.initial ?? '');
      setLast(request);
    }
  }
  const words = request ?? last;
  const trimmed = value.trim();
  const unchanged = request?.initial !== undefined && trimmed === request.initial.trim();

  function submit() {
    if (!request || !trimmed) return;
    onClose();
    if (!unchanged) request.onSubmit(trimmed);
  }

  return (
    // A name to type: on an iPad a centred card, which keeps above the keyboard (not a popover).
    <PageSheet visible={request !== null} title={words?.title ?? ''} subtitle={words?.subtitle} onClose={onClose} popover={false}>
      <View style={{ paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.lg }}>
        <TextInput
          autoFocus
          value={value}
          onChangeText={setValue}
          onSubmitEditing={submit}
          placeholder={words?.placeholder}
          placeholderTextColor={colors.mu2}
          returnKeyType="done"
          maxLength={words?.maxLength ?? 200}
          selectTextOnFocus={words?.initial !== undefined}
          accessibilityLabel={words?.placeholder}
          style={[
            type.field,
            { height: 48, paddingHorizontal: space.md, borderRadius: radius.field, borderCurve: 'continuous', backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line },
          ]}
        />
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <SheetButton label="Cancel" onPress={onClose} />
          <SheetButton label={words?.confirm ?? 'Save'} primary disabled={!trimmed || unchanged} onPress={submit} />
        </View>
      </View>
    </PageSheet>
  );
}
