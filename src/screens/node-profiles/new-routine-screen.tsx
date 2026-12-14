import { usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCreateRoutine, useNodeDirectory } from '@/api/node/nodes';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { ActionMenu } from '@/screens/node-create/action-menu';
import { Field, FormError, PrimaryButton, SheetTitle, TextField } from '@/screens/node-create/ui';
import { colors, radius, space } from '@/theme';
import { goBackOr } from '@/utils/go-back';
import { haptics } from '@/utils/haptics';

import { confirmDiscard } from './confirm';
import { ProfileGone, ProfileLoading, screenTop } from './profile-ui';
import { deviceTimeZone, HOURS, hourLabel, REPEATS, scheduleCron, scheduleLabel, type Repeat } from './routine-schedule';

/**
 * New routine, a sheet over a node's Routines: a name, what to do, and when
 * (every day, weekdays, every Monday or every hour, at an hour, in this
 * phone's time zone, which is sent as the web sends the browser's). It runs
 * as the node and reports in its chat. Routines that start on a change in
 * Ensemble or a webhook are made on the web; the phone lists, runs and
 * deletes them all. Closing with something typed asks first.
 */
export function NewRoutineScreen({ nodeId }: { nodeId: string }) {
  const insets = useSafeAreaInsets();
  const directory = useNodeDirectory();
  const create = useCreateRoutine();
  const [title, setTitle] = useState('');
  const [instruction, setInstruction] = useState('');
  const [repeat, setRepeat] = useState<Repeat>('daily');
  const [hour, setHour] = useState(9);
  const [done, setDone] = useState(false);
  const zone = deviceTimeZone();
  const node = directory.data?.nodes.find((row) => row.id === nodeId);
  const close = () => goBackOr({ pathname: '/node/node-profile/[nodeId]/routines', params: { nodeId } });
  const ready = title.trim().length > 0 && instruction.trim().length > 0;
  const typed = title.trim().length > 0 || instruction.trim().length > 0;

  // Something typed and not made: closing (the close button, a swipe down, Back) asks first.
  usePreventRemove(typed && !done, ({ repeat: leave }) => {
    void confirmDiscard('Discard this routine?').then((discard) => discard && leave());
  });
  // Made: close once the guard is off.
  useEffect(() => {
    if (done) goBackOr({ pathname: '/node/node-profile/[nodeId]/routines', params: { nodeId } });
  }, [done, nodeId]);

  const save = () => {
    if (!node || !ready) return;
    create.mutate(
      { title: title.trim(), instruction: instruction.trim(), nodeId: node.id, cron: scheduleCron(repeat, hour), timezone: zone },
      {
        onSuccess: () => {
          haptics.success();
          setDone(true);
        },
      },
    );
  };

  if (!node) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: space.screen, paddingTop: space.screen + screenTop(insets.top), gap: 16 }}>
        <SheetTitle title="New routine" size="medium" onClose={close} />
        {directory.isPending ? <ProfileLoading /> : <ProfileGone title="This node is gone" body="It may have been deleted." />}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAwareScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: space.screen, paddingTop: space.screen + screenTop(insets.top), paddingBottom: 24, gap: 18 }} keyboardShouldPersistTaps="handled" bottomOffset={100}>
        <SheetTitle title="New routine" size="medium" onClose={close} />
        <Field label="Name">
          <TextField accessibilityLabel="Name" value={title} onChangeText={setTitle} placeholder="Morning papers" maxLength={120} returnKeyType="next" />
        </Field>
        <Field label="What to do" hint={`${node.name} does this and reports in its chat.`}>
          <TextField accessibilityLabel="What to do" value={instruction} onChangeText={setInstruction} placeholder="Find new papers on my reading topics and list the three best." multiline minHeight={110} maxLength={4000} />
        </Field>
        <Field label="When" hint={`In ${zone}, this phone's time zone.`}>
          <View style={{ borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.s1, overflow: 'hidden' }}>
            <ActionMenu stretch label={`Repeat, ${REPEATS.find((row) => row.id === repeat)!.label}`} groups={[{ key: 'repeat', items: REPEATS.map((row) => ({ key: row.id, label: row.label, checked: row.id === repeat, onPress: () => setRepeat(row.id) })) }]}>
              <MenuField label="Repeat" value={REPEATS.find((row) => row.id === repeat)!.label} />
            </ActionMenu>
            {repeat === 'hourly' ? null : (
              <>
                <View style={{ height: 1, marginLeft: space.lg, backgroundColor: colors.line }} />
                <ActionMenu stretch label={`At, ${hourLabel(hour)}`} groups={[{ key: 'hour', items: HOURS.map((value) => ({ key: String(value), label: hourLabel(value), checked: value === hour, onPress: () => setHour(value) })) }]}>
                  <MenuField label="At" value={hourLabel(hour)} />
                </ActionMenu>
              </>
            )}
          </View>
        </Field>
        <AppText variant="note" style={{ marginHorizontal: 4 }}>
          {`${scheduleLabel(repeat, hour)}. Routines that start when something changes in Ensemble, or when a webhook calls, are made on the web.`}
        </AppText>
        <FormError text={create.error ? create.error.message : null} />
      </KeyboardAwareScrollView>
      <KeyboardStickyView offset={{ opened: Math.max(insets.bottom, 12) }} style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12) + 12, backgroundColor: colors.bg }}>
        <PrimaryButton label="Create routine" busy={create.isPending} disabled={!ready} onPress={save} />
      </KeyboardStickyView>
    </View>
  );
}

function MenuField({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ minHeight: 48, paddingHorizontal: space.lg, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <AppText variant="body" style={{ flex: 1 }}>
        {label}
      </AppText>
      <AppText variant="callout" style={{ color: colors.mu }}>
        {value}
      </AppText>
      <Icon name="chevronUpDown" size={14} color={colors.mu2} />
    </View>
  );
}
