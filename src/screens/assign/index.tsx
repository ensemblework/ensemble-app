import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAssign } from '@/api/hub/assign';
import { quickAssignBody } from '@/api/hub/assign-rules';
import { removeProfilePatch, useSaveProfiles, type RunProfile } from '@/api/hub/run-profiles';
import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { openInTab } from '@/components/split-view';
import { colors, radius, space } from '@/theme';
import { goBackOr } from '@/utils/go-back';
import { haptics } from '@/utils/haptics';

import { CustomStep, type CustomMode } from './custom-step';
import { useAssignData } from './data';
import { FooterButtons } from './parts';
import { ProfilesStep } from './profiles-step';

type Step = { kind: 'profiles' } | { kind: 'form'; mode: CustomMode; profile: RunProfile; key: number };
type Done = { title: string; text: string; threadId?: string };

/**
 * Assign to an agent, in two steps (the web's Quick assign and "Assign to agent" dialog):
 * 1. the saved run profiles, each assigned with one tap; + makes a new one (at most three); Custom opens
 * 2. every option the web offers: profile, agent and model, thinking and context, runs on, where it works,
 *    mode and more. The same form makes and edits profiles.
 * Opened from a task's page (and anywhere a task is handed to an agent) as a page sheet:
 * `router.push({ pathname: '/assign', params: { taskId } })`.
 */
export function AssignScreen({ taskId }: { taskId: string }) {
  const insets = useSafeAreaInsets();
  const data = useAssignData(taskId);
  const assign = useAssign();
  const saveProfiles = useSaveProfiles();
  const [step, setStep] = useState<Step>({ kind: 'profiles' });
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const close = () => goBackOr('/today');
  const taskTitle = data.task.data?.title ?? null;

  const send = (body: Record<string, unknown>, where: string | null, profileId: string | null) => {
    setError(null);
    setPendingId(profileId ?? '__form');
    assign.mutate(body, {
      onSuccess: (result) => {
        haptics.success();
        const cloud = body.target === 'cloud';
        setDone({
          title: 'Assigned',
          text: cloud
            ? `Sent to ${where ?? 'your computer'}, which starts it in the agent's cloud.`
            : result.threadId
              ? `The team's lead is queued${where ? ` for ${where}` : ''}. Follow it on the task.`
              : where
                ? `Queued for ${where}. If it is asleep or Ensemble is not running there, it starts when it is back.`
                : 'The agent started. Follow it in Runs.',
          ...(result.threadId ? { threadId: result.threadId } : {}),
        });
      },
      onError: (failure) => {
        haptics.error();
        setError(failure instanceof Error ? failure.message : "Couldn't assign it. Try again.");
      },
      onSettled: () => setPendingId(null),
    });
  };

  const quickAssign = (profile: RunProfile) => {
    const devices = data.runners.data?.devices ?? [];
    try {
      const body = quickAssignBody(taskId, profile, devices, data.runners.data?.serverRunner === true);
      const device = devices.find((row) => row.id === body.deviceId);
      send(body, device?.name ?? null, profile.id);
    } catch (problem) {
      haptics.warning();
      setError(problem instanceof Error ? problem.message : "Couldn't assign it.");
    }
  };

  const saveSettings = (patch: Parameters<typeof saveProfiles.mutate>[0]) => {
    setError(null);
    saveProfiles.mutate(patch, {
      onSuccess: () => haptics.success(),
      onError: (failure) => {
        haptics.error();
        setError(failure instanceof Error ? failure.message : "Couldn't save the profiles. Try again.");
      },
    });
  };

  if (!taskId) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.sheet, padding: space.screen, gap: space.lg, justifyContent: 'center' }}>
        <AppText variant="callout">Open Assign from a task.</AppText>
        <FooterButtons primary="Close" onPrimary={close} />
      </View>
    );
  }

  if (done) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.sheet, paddingHorizontal: space.screen, paddingBottom: Math.max(insets.bottom, space.lg) + space.xs }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md }}>
          <View style={{ width: 64, height: 64, borderRadius: radius.capsule, backgroundColor: colors.greenSoft, borderWidth: 1, borderColor: colors.greenLine, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="check" size={28} color={colors.green} />
          </View>
          <AppText variant="sheetTitle" accessibilityRole="header">
            {done.title}
          </AppText>
          {taskTitle ? (
            <AppText variant="itemTitle" style={{ textAlign: 'center' }}>
              {taskTitle}
            </AppText>
          ) : null}
          <AppText variant="callout" style={{ textAlign: 'center' }}>
            {done.text}
          </AppText>
        </View>
        <View style={{ gap: space.sm }}>
          <FooterButtons
            primary="Done"
            onPrimary={close}
            secondary={done.threadId ? 'Open thread' : 'Open Runs'}
            onSecondary={() => {
              // A sheet never leads to a drill-in inside it: close, then open.
              close();
              const href = done.threadId ? ({ pathname: '/agents/[threadId]', params: { threadId: done.threadId } } as const) : '/more/runs';
              openInTab(href, () => router.push(href, { withAnchor: true }));
            }}
          />
        </View>
      </View>
    );
  }

  if (step.kind === 'form') {
    return (
      <CustomStep
        key={step.key}
        data={data}
        mode={step.mode}
        profile={step.profile}
        taskId={taskId}
        taskTitle={taskTitle}
        onBack={() => {
          setError(null);
          setStep({ kind: 'profiles' });
        }}
        onClose={close}
        onAssign={(body, where) => send(body, where, null)}
        assigning={pendingId !== null}
        assignError={error}
        onSaved={() => setStep({ kind: 'profiles' })}
      />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ProfilesStep
        data={data}
        taskTitle={taskTitle}
        pendingId={pendingId}
        error={error}
        saving={saveProfiles.isPending}
        onAssign={quickAssign}
        onCustom={() => setStep({ kind: 'form', mode: { kind: 'custom' }, profile: data.defaultChoice, key: Date.now() })}
        onNew={() => setStep({ kind: 'form', mode: { kind: 'new' }, profile: data.defaultChoice, key: Date.now() })}
        onEdit={(profile) => setStep({ kind: 'form', mode: { kind: 'edit', profileId: profile.id }, profile, key: Date.now() })}
        onMakeDefault={(profile) => saveSettings({ defaultRunProfileId: profile.id })}
        onDelete={(profile) => data.settings.data && saveSettings(removeProfilePatch(data.settings.data, profile.id))}
        onClose={close}
      />
      {saveProfiles.isPending ? (
        <View accessibilityElementsHidden style={{ position: 'absolute', bottom: insets.bottom + space.lg, alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.capsule, backgroundColor: colors.s3 }}>
          <AppText variant="caption" style={{ color: colors.tx }}>
            Saving…
          </AppText>
        </View>
      ) : null}
    </View>
  );
}
