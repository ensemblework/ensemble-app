import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { ApiError } from '@/api/client';
import { useDeleteHandwriting, useHandwriting, useHandwritingConsent, useLearnHandwriting, useSaveHandwriting, useSetHandwritingConsent, } from '@/api/hub/handwriting';
import { useModuleOn } from '@/api/hub/shell';
import { AppText } from '@/components/app-text';
import { ChoiceSheet } from '@/components/choice-sheet';
import { ErrorState } from '@/components/error-state';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { readableContent } from '@/components/readable-column';
import { ScreenTitle, SectionLabel } from '@/screens/more/ui';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';
import { defaultStyleProfile, type DiagramHabit, type DiagramHabits } from '@/vendor/drawing';
import { TEACH_KEYS } from '@/vendor/handwriting/teach';

import { diagramLine, learningLine } from './handwriting-lines';
import { RowGroup, SettingRow, SettingSwitch } from './rows';

/**
 * Settings › Handwriting, as the web's (apps/hub-web/components/handwriting/teach-handwriting.tsx and
 * diagram-habits.tsx): the consent switch, Teach my handwriting (its own screen, written with the Pencil), Learn now
 * and what learning found, how the person draws diagrams, and Delete my handwriting. With the switch off only the
 * switch shows. On an iPad it is where a hand is taught; the phone shows it too.
 */

const CHOICES = {
  direction: [
    ['down', 'Top to bottom'],
    ['right', 'Left to right'],
    ['up', 'Bottom to top'],
    ['left', 'Right to left'],
  ],
  edge: [
    ['straight', 'Straight'],
    ['curved', 'Curved'],
    ['elbow', 'Elbow'],
  ],
  labels: [
    ['typed', 'Typed'],
    ['handwritten', 'Handwritten'],
  ],
} as const;
type Settable = keyof typeof CHOICES;
const ROWS: { habit: Settable; title: string; note: string }[] = [
  { habit: 'direction', title: 'Layout', note: 'Which way your diagrams run.' },
  { habit: 'edge', title: 'Edges', note: 'How the lines between blocks bend.' },
  { habit: 'labels', title: 'Labels', note: 'Handwritten: Ensemble offers to add a diagram’s notes in your handwriting after drawing it. Its labels stay typed.' },
];
const labelOf = (habit: Settable, value: string) => CHOICES[habit].find(([choice]) => choice === value)?.[1] ?? value;

export function HandwritingSettingsScreen() {
  const drawingsOn = useModuleOn('drawings');
  const diagramsOn = useModuleOn('diagrams');
  const consent = useHandwritingConsent();
  const allowed = consent.data === true;
  const style = useHandwriting(allowed);
  const setConsent = useSetHandwritingConsent();
  const learn = useLearnHandwriting();
  const remove = useDeleteHandwriting();
  const save = useSaveHandwriting();
  const [picking, setPicking] = useState<Settable | null>(null);

  const view = style.data;
  const profile = view?.profile ?? null;
  const taught = profile ? Object.keys(profile.glyphs).filter((key) => TEACH_KEYS.includes(key)).length : 0;

  const switchConsent = (on: boolean) => {
    const go = () =>
      setConsent.mutate(on, {
        onSuccess: () => haptics.success(),
        onError: (error) => {
          haptics.error();
          Alert.alert("Couldn't change the setting", error instanceof ApiError ? error.message : 'Check the connection and try again.');
        },
      });
    // Off deletes the taught letters and every reading: it asks first when that loses something.
    if (!on && profile) {
      Alert.alert('Turn off and delete your handwriting?', 'Ensemble forgets the letters you taught it and what it read of your handwriting. Your drawings and notes stay as they are.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Turn off', style: 'destructive', onPress: go },
      ]);
    } else go();
  };

  // Learn now's outcome, once the pass it started ends.
  const asked = useRef(false);
  const running = view?.learning?.running === true;
  const wasRunning = useRef(running);
  useEffect(() => {
    if (wasRunning.current && !running && asked.current) {
      asked.current = false;
      const attempt = view?.learning?.attempt;
      if (attempt?.status === 'learned') haptics.success();
      else if (attempt?.status === 'retry') haptics.error();
    }
    wasRunning.current = running;
  }, [running, view?.learning?.attempt]);

  const learnNow = () =>
    learn.mutate(undefined, {
      onSuccess: () => {
        asked.current = true;
      },
      onError: (error) => {
        haptics.error();
        Alert.alert('Not learned', error instanceof ApiError ? error.message : 'Check the connection and try again.');
      },
    });

  const askDelete = () =>
    Alert.alert('Delete your handwriting?', 'Ensemble forgets the letters you taught it and writes typed text instead. Your drawings and notes stay as they are.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete handwriting',
        style: 'destructive',
        onPress: () =>
          remove.mutate(undefined, {
            onSuccess: () => haptics.success(),
            onError: (error) => Alert.alert('Not deleted', error instanceof ApiError ? error.message : 'Check the connection and try again.'),
          }),
      },
    ]);

  // A habit set here is the person's; choosing "As learned" gives it back to learning (the web's rule).
  const habits: DiagramHabits = (profile ?? defaultStyleProfile()).diagram;
  const set = new Set<DiagramHabit>(habits.set ?? []);
  const learned = new Set<DiagramHabit>((habits.learned ?? []).filter((habit) => !set.has(habit)));
  const choose = (habit: Settable, value: string | null) => {
    setPicking(null);
    if (!view) return;
    const nextSet = new Set(set);
    const next: DiagramHabits = { ...habits };
    if (value === null) nextSet.delete(habit);
    else {
      nextSet.add(habit);
      (next as unknown as Record<Settable, string>)[habit] = value;
    }
    next.set = [...nextSet];
    next.learned = [...learned].filter((each) => each !== habit);
    save.mutate(
      { profile: { ...(profile ?? defaultStyleProfile()), diagram: next }, version: view.version },
      {
        onSuccess: () => haptics.select(),
        onError: (error) => Alert.alert('Not saved', error instanceof ApiError ? error.message : 'Check the connection and try again.'),
      },
    );
  };
  const habitValue = (habit: Settable) => (set.has(habit) ? labelOf(habit, habits[habit]) : learned.has(habit) ? `Learned: ${labelOf(habit, habits[habit])}` : 'As each diagram says');

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={[readableContent, { paddingBottom: 80 }]}>
      <ScreenTitle title="Handwriting" />
      <View style={{ paddingHorizontal: space.screen, paddingTop: space.sm }}>
        {consent.isError ? (
          <View style={{ paddingTop: 48 }}>
            <ErrorState title="Couldn't load your handwriting" onRetry={() => void consent.refetch()} />
          </View>
        ) : consent.isPending ? (
          <View accessibilityLabel="Loading" style={{ paddingTop: space.xl }}>
            <LoadingSkeleton height={150} radius={radius.xl} />
          </View>
        ) : (
          <>
            <SectionLabel title="Consent" />
            <RowGroup>
              <SettingRow
                icon="inkPen"
                label="Let Ensemble's AI read and learn my handwriting"
                trailing={<SettingSwitch label="Let Ensemble's AI read and learn my handwriting" value={allowed} onValueChange={switchConsent} />}
              />
            </RowGroup>
            <Note>
              {allowed
                ? 'Ensemble reads your handwritten notes for search and its answers, and learns your hand to write like you when you ask. Turning it off deletes what it read and the letters you taught.'
                : drawingsOn
                  ? 'Off: Ensemble never reads your handwriting, and nothing is written in your hand.'
                  : 'Drawing is off in this space. You can still choose whether Ensemble may read your handwriting.'}
            </Note>

            {allowed ? (
              style.isError && !view ? (
                <View style={{ paddingTop: space.xl }}>
                  <ErrorState title="Couldn't load your handwriting" onRetry={() => void style.refetch()} />
                </View>
              ) : !view ? (
                <View accessibilityLabel="Loading" style={{ paddingTop: space.xl }}>
                  <LoadingSkeleton height={200} radius={radius.xl} />
                </View>
              ) : (
                <>
                  <SectionLabel title="Your hand" />
                  <RowGroup>
                    <SettingRow
                      icon="pencil"
                      label="Teach my handwriting"
                      value={taught ? `${taught} of ${TEACH_KEYS.length}` : 'Not started'}
                      onPress={() => router.push('/settings/teach-handwriting')}
                      accessibilityHint="Write each letter in its box with your Pencil"
                    />
                    <SettingRow icon="sparkle" label={running ? 'Learning…' : 'Learn now'} onPress={running || learn.isPending || !profile ? undefined : learnNow} busy={learn.isPending} />
                  </RowGroup>
                  <Note>{profile ? learningLine(view.learning) : 'Teach your handwriting first: then Ensemble also learns from your notes each week.'}</Note>

                  {diagramsOn ? (
                    <>
                      <SectionLabel title="How you draw diagrams" />
                      <RowGroup>
                        {ROWS.map((row) => (
                          <SettingRow key={row.habit} label={row.title} value={habitValue(row.habit)} onPress={save.isPending ? undefined : () => setPicking(row.habit)} />
                        ))}
                      </RowGroup>
                      <Note>
                        {[
                          'When you ask for a diagram drawn like yours, Ensemble draws it this way. It learns these each week from diagrams you make yourself, only from what you changed from the blank diagram, template or import you started with; a habit you set here stays as you set it.',
                          diagramLine(view),
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      </Note>
                    </>
                  ) : null}

                  {profile ? (
                    <>
                      <SectionLabel title="Delete" />
                      <RowGroup>
                        <SettingRow icon="trash" label="Delete my handwriting" tone="danger" onPress={remove.isPending ? undefined : askDelete} busy={remove.isPending} />
                      </RowGroup>
                      <Note>Ensemble forgets the letters you taught it. Your drawings and notes stay as they are.</Note>
                    </>
                  ) : null}
                </>
              )
            ) : null}
          </>
        )}
      </View>

      <ChoiceSheet visible={picking !== null} title={picking ? ROWS.find((row) => row.habit === picking)!.title : ''} subtitle={picking ? ROWS.find((row) => row.habit === picking)!.note : undefined} onClose={() => setPicking(null)}>
        {picking ? (
          <RowGroup>
            <SettingRow label={learned.has(picking) ? `As learned: ${labelOf(picking, habits[picking])}` : 'As each diagram says'} selected={!set.has(picking)} onPress={() => choose(picking, null)} />
            {CHOICES[picking].map(([value, label]) => (
              <SettingRow key={value} label={label} selected={set.has(picking) && habits[picking] === value} onPress={() => choose(picking, value)} />
            ))}
          </RowGroup>
        ) : null}
      </ChoiceSheet>
    </ScrollView>
  );
}

function Note({ children }: { children: string }) {
  return (
    <AppText variant="caption" style={{ color: colors.mu, marginTop: space.sm, marginHorizontal: 6 }}>
      {children}
    </AppText>
  );
}
