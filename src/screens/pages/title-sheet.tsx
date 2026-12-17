import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, TextInput, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, radius, space, type } from '@/theme';
import { haptics } from '@/utils/haptics';

import { later, reason } from './failure';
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
  /** What a refusal is called ("Couldn't make the page"), over the server's reason. */
  failure?: string;
  /**
   * Saves. When it returns a promise the sheet stays open, saying it is working, until the server
   * answers: it closes once saved, or shows why it was refused and keeps the name to try again.
   */
  onSubmit: (value: string) => void | Promise<unknown>;
};

/** What the sheet is doing with the name: waiting for it, saving it, or showing why it was refused. */
export type TitleSheetState = { status: 'idle' } | { status: 'saving' } | { status: 'failed'; message: string };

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
  const [state, setState] = useState<TitleSheetState>({ status: 'idle' });
  if (request !== shown) {
    setShown(request);
    setState({ status: 'idle' });
    if (request) {
      setValue(request.initial ?? '');
      setLast(request);
    }
  }
  // The request on screen now, read when the server answers (the sheet may have been closed or reused by then).
  const current = useRef(request);
  useEffect(() => {
    current.current = request;
  });
  const words = request ?? last;
  const trimmed = value.trim();
  const unchanged = request?.initial !== undefined && trimmed === request.initial.trim();
  const saving = state.status === 'saving';

  function submit() {
    if (!request || !trimmed || saving) return;
    if (unchanged) {
      onClose();
      return;
    }
    const answer = request.onSubmit(trimmed);
    if (!answer) {
      onClose();
      return;
    }
    const asked = request;
    setState({ status: 'saving' });
    answer.then(
      () => {
        if (current.current === asked) onClose();
      },
      (error: unknown) => {
        haptics.error();
        const message = reason(error);
        const title = asked.failure ?? "Couldn't save it";
        // Still open: the reason shows in the sheet, with the name kept to try again.
        if (current.current === asked) setState({ status: 'failed', message: `${title}. ${message}` });
        // Closed while it was saving: an alert, once the sheet has gone.
        else later(() => Alert.alert(title, message));
      },
    );
  }

  return (
    // A name to type: on an iPad a centred card, which keeps above the keyboard (not a popover).
    <PageSheet visible={request !== null} title={words?.title ?? ''} subtitle={words?.subtitle} onClose={onClose} popover={false}>
      <View style={{ paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.lg }}>
        <TextInput
          autoFocus
          value={value}
          onChangeText={(text) => {
            setValue(text);
            if (state.status === 'failed') setState({ status: 'idle' });
          }}
          onSubmitEditing={submit}
          editable={!saving}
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
        {state.status === 'failed' ? (
          <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, padding: space.md, borderRadius: radius.sm, borderCurve: 'continuous', backgroundColor: colors.redSoft }}>
            <Icon name="error" size={16} color={colors.red} />
            <AppText variant="callout" style={{ flex: 1, color: colors.tx }}>
              {state.message}
            </AppText>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <SheetButton label="Cancel" onPress={onClose} />
          <SheetButton
            label={saving ? 'Saving' : state.status === 'failed' ? 'Try again' : (words?.confirm ?? 'Save')}
            primary
            disabled={!trimmed || unchanged || saving}
            onPress={submit}
            leading={saving ? <ActivityIndicator size="small" color={colors.buttonLightText} /> : undefined}
          />
        </View>
      </View>
    </PageSheet>
  );
}
