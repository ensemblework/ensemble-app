import { Stack, usePreventRemove } from 'expo-router';
import type { DOMProps } from 'expo/dom';
import { memo, useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';

import { ApiError } from '@/api/client';
import { useHandwriting, useHandwritingConsent, useSaveHandwriting } from '@/api/hub/handwriting';
import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { headerRightButtons } from '@/components/header-buttons';
import { useHeaderOverlap } from '@/components/header-overlap';
import type { InkModeName } from '@/dom/page-editor/commands';
import TeachBoxes, { type TeachCommand } from '@/dom/handwriting/teach-boxes';
import { colors, space } from '@/theme';
import { haptics } from '@/utils/haptics';
import type { StyleProfile } from '@/vendor/drawing';

const Boxes = memo(TeachBoxes);

const DOM: DOMProps = {
  scrollEnabled: false,
  bounces: false,
  contentInsetAdjustmentBehavior: 'never',
  automaticallyAdjustsScrollIndicatorInsets: false,
  hideKeyboardAccessoryView: true,
  style: { flex: 1, backgroundColor: colors.bg },
};

/**
 * Teach my handwriting (Settings › Handwriting): the web's boxes, one letter or word each, written with the Pencil
 * (src/dom/handwriting/teach-boxes.tsx). A pen writes at once; Draw lets a finger write too. Save makes the profile
 * from the boxes (the web's rules) and saves it over the version read; leaving with letters not saved asks first.
 */
export function TeachHandwritingScreen() {
  const headerOverlap = useHeaderOverlap();
  const consent = useHandwritingConsent();
  const style = useHandwriting(consent.data === true);
  const save = useSaveHandwriting();
  const [mode, setMode] = useState<InkModeName>('pen');
  const [state, setState] = useState({ written: 0, total: 0, dirty: false, penSeen: false });
  const [command, setCommand] = useState<{ seq: number; command: TeachCommand } | null>(null);
  const seq = useRef(0);
  const send = useCallback((next: TeachCommand) => {
    seq.current += 1;
    setCommand({ seq: seq.current, command: next });
  }, []);

  const view = style.data;
  // The edits the last save held: the boxes say "not saved" past them.
  const [savedEdits, setSavedEdits] = useState(0);
  const onProfile = useCallback(
    (profile: StyleProfile, edits: number) => {
      if (!view) return;
      save.mutate(
        { profile, version: view.version },
        {
          onSuccess: () => {
            setSavedEdits(edits);
            haptics.success();
          },
          onError: (error) => {
            haptics.error();
            if (error instanceof ApiError && error.status === 409) Alert.alert('Saved somewhere else', `${error.message} Your boxes stay as they are here.`);
            else Alert.alert('Handwriting not saved', error instanceof ApiError ? error.message : 'Check the connection and try again.');
          },
        },
      );
    },
    [save, view],
  );

  // Letters written and not saved: leaving asks first, as the web's page does.
  usePreventRemove(state.dirty && !save.isPending, ({ repeat }) => {
    Alert.alert('Save your handwriting?', 'The letters you wrote here are not saved yet.', [
      { text: 'Keep writing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => repeat() },
    ]);
  });

  const header = (
    <Stack.Screen
      options={{
        headerTitle: 'Teach my handwriting',
        ...headerRightButtons(view
          ? () => (
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <GlassButton icon="draw" label="Write with a finger" selected={mode === 'draw'} onPress={() => setMode(mode === 'draw' ? 'pen' : 'draw')} />
                <GlassButton icon="check" label={save.isPending ? 'Saving' : 'Save'} disabled={!state.dirty || save.isPending} onPress={() => send({ type: 'save' })} />
              </View>
            )
          : undefined),
      }}
    />
  );

  if (consent.data === false) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: headerOverlap, justifyContent: 'center' }}>
        {header}
        <ErrorState title="Handwriting is off" body="Turn on “Let Ensemble's AI read and learn my handwriting” in Settings › Handwriting first." />
      </View>
    );
  }
  if ((consent.isError || style.isError) && !view) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: headerOverlap, justifyContent: 'center' }}>
        {header}
        <ErrorState title="Couldn't load your handwriting" onRetry={() => void (consent.isError ? consent.refetch() : style.refetch())} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {header}
      <View style={{ flex: 1, marginTop: headerOverlap }}>
        <View style={{ paddingHorizontal: space.screen, paddingVertical: space.sm, flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
          <AppText variant="caption" style={{ color: colors.mu, flex: 1 }}>
            {mode === 'draw' ? 'A finger writes in the boxes. Turn it off to scroll with a finger.' : 'Write each letter in its box with your Pencil. Scroll with a finger.'}
          </AppText>
          {state.total ? (
            <AppText variant="caption" style={{ color: state.dirty ? colors.tx2 : colors.mu }}>
              {state.written} of {state.total}
              {state.dirty ? ' · not saved' : ''}
            </AppText>
          ) : null}
        </View>
        {view ? (
          // Its own box: in the web preview the boxes fill their parent, which must not hold the line above.
          <View style={{ flex: 1 }}>
            <Boxes
              profile={view.profile}
              learned={view.learning?.learned ?? []}
              mode={mode}
              command={command}
              savedEdits={savedEdits}
              onState={setState}
              onProfile={onProfile}
              onModeChange={setMode}
              dom={DOM}
            />
          </View>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={colors.mu} accessibilityLabel="Opening your handwriting" />
          </View>
        )}
      </View>
    </View>
  );
}
