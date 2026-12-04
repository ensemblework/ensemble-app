import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { ApiError } from '@/api/client';
import { useUpdateCrew } from '@/api/node/crews';
import type { GroupMode, NodeRoomInfo } from '@/api/node/nodes';
import { CREW_TITLE_MAX } from '@/api/node/nodes-handle';
import { AppText } from '@/components/app-text';
import { colors, radius, space } from '@/theme';
import { Field, FormError, PillSwitch, TextField } from '@/screens/node-create/ui';

const MODES = [
  { value: 'coordinated', label: 'Coordinated' },
  { value: 'independent', label: 'Independent' },
] as const;

/**
 * Name with Save, and Group answers (designs 17 and 18). Saving the name
 * keeps what was typed when the server refuses it; switching Group answers
 * saves at once and goes back if it fails.
 */
export function CrewSettingsFields({ room }: { room: NodeRoomInfo }) {
  // One hook per action: a second `mutate` on one hook would drop the first call's callbacks.
  const rename = useUpdateCrew();
  const answer = useUpdateCrew();
  const [title, setTitle] = useState(room.title ?? '');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [mode, setMode] = useState<GroupMode>(room.mode ?? 'coordinated');
  const [modeError, setModeError] = useState<string | null>(null);
  const changed = title.trim() !== (room.title ?? '') && title.trim().length > 0;

  const saveTitle = async () => {
    if (!title.trim()) return setTitleError('Give it a name.');
    if (!changed || rename.isPending) return;
    try {
      await rename.mutateAsync({ roomId: room.id, changes: { title: title.trim() } });
      setTitleError(null);
    } catch (failure) {
      setTitleError(failure instanceof ApiError ? failure.message : "Couldn't rename the crew. Try again.");
    }
  };

  const changeMode = async (next: GroupMode) => {
    if (next === mode || answer.isPending) return;
    const before = mode;
    setMode(next);
    setModeError(null);
    try {
      await answer.mutateAsync({ roomId: room.id, changes: { mode: next } });
    } catch (failure) {
      setMode(before);
      setModeError(failure instanceof Error ? failure.message : "Couldn't change how the crew answers. Try again.");
    }
  };

  return (
    <View style={{ gap: 16 }}>
      <Field label="Name" error={titleError}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <TextField
              accessibilityLabel="Crew name"
              value={title}
              onChangeText={(value) => {
                setTitle(value);
                setTitleError(null);
              }}
              maxLength={CREW_TITLE_MAX}
              invalid={Boolean(titleError)}
              returnKeyType="done"
              onSubmitEditing={() => void saveTitle()}
              style={{ color: colors.tx }}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save name"
            accessibilityState={{ disabled: !changed, busy: rename.isPending }}
            disabled={!changed || rename.isPending}
            hitSlop={4}
            onPress={() => void saveTitle()}
            style={({ pressed }) => ({
              height: 40,
              minWidth: 64,
              paddingHorizontal: space.lg,
              borderRadius: radius.pill,
              backgroundColor: pressed ? colors.s3 : colors.segmentOn,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: changed ? 1 : 0.6,
            })}>
            {rename.isPending ? (
              <ActivityIndicator color={colors.tx} />
            ) : (
              <AppText variant="callout" style={{ color: colors.tx, fontWeight: '600' }}>
                Save
              </AppText>
            )}
          </Pressable>
        </View>
      </Field>
      <Field label="Group answers" hint="When a message names several nodes.">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <PillSwitch label="Group answers" options={MODES} value={mode} onChange={(next) => void changeMode(next)} />
          {answer.isPending ? <ActivityIndicator color={colors.mu} /> : null}
        </View>
      </Field>
      <FormError text={modeError} />
    </View>
  );
}
