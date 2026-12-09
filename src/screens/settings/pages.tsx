import type { ReactNode } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { ApiError } from '@/api/client';
import { useUsage } from '@/api/hub/metrics';
import { planLine } from '@/api/hub/metrics-view';
import { THEME_LABEL, useAccountSettings, useUpdateSettings, type Settings, type SettingsPatch } from '@/api/hub/settings';
import { AgentLogo } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { readableContent } from '@/components/readable-column';
import { ScreenTitle, SectionLabel } from '@/screens/more/ui';
import { openWeb, WEB } from '@/screens/more/web';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

import { RowGroup, SettingRow, SettingSwitch } from './rows';

/**
 * Settings' own pages, pushed from Settings with the native back button, as
 * in iPhone Settings: Appearance, Notifications and Agents. Each reads and
 * writes `/api/settings`, the same settings as the web app.
 */

/**
 * Save a change; say so if it fails (the row has already moved back). The
 * alert hangs on the save's own promise, so it shows even after a quick Back
 * or a second tap.
 */
function useSave() {
  const update = useUpdateSettings();
  return (patch: SettingsPatch, what: string) => {
    update.mutateAsync(patch).catch((error: unknown) => {
      haptics.error();
      Alert.alert(`Couldn't change ${what}`, error instanceof ApiError ? error.message : 'Check the connection and try again.');
    });
  };
}

/** A settings page: the large title, then its rows once the settings have loaded. */
function SettingsPage({ title, children }: { title: string; children: (settings: Settings) => ReactNode }) {
  const account = useAccountSettings();
  const settings = account.data?.settings;
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={[readableContent, { paddingBottom: 80 }]}>
      <ScreenTitle title={title} />
      <View style={{ paddingHorizontal: space.screen, paddingTop: space.sm }}>
        {settings ? (
          children(settings)
        ) : account.isError ? (
          <View style={{ paddingTop: 48 }}>
            <ErrorState title="Couldn't load your settings" onRetry={() => void account.refetch()} />
          </View>
        ) : (
          <View accessibilityLabel="Loading" style={{ paddingTop: space.xl }}>
            <LoadingSkeleton height={150} radius={radius.xl} />
          </View>
        )}
      </View>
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

const THEMES: Settings['appearance']['theme'][] = ['dark', 'light', 'system'];

export function AppearanceSettingsScreen() {
  const save = useSave();
  return (
    <SettingsPage title="Appearance">
      {(settings) => (
        <>
          <SectionLabel title="Ensemble on the web" />
          <RowGroup plain>
            {THEMES.map((theme) => (
              <SettingRow
                key={theme}
                label={THEME_LABEL[theme]}
                selected={settings.appearance.theme === theme}
                onPress={() => {
                  if (settings.appearance.theme !== theme) save({ appearance: { theme } }, 'the appearance');
                }}
              />
            ))}
          </RowGroup>
          <Note>The phone app is always dark. This sets the Ensemble web app.</Note>
        </>
      )}
    </SettingsPage>
  );
}

export function NotificationSettingsScreen() {
  const save = useSave();
  return (
    <SettingsPage title="Notifications">
      {(settings) => (
        <>
          <SectionLabel title="Quiet hours" />
          <RowGroup>
            <SettingRow
              icon="bell"
              label="Quiet hours"
              trailing={<SettingSwitch label="Quiet hours" value={settings.quietHours.enabled} onValueChange={(enabled) => save({ quietHours: { enabled } }, 'quiet hours')} />}
            />
            <SettingRow icon="clock" label="Times" value={`${settings.quietHours.from}–${settings.quietHours.until}`} />
          </RowGroup>
          <Note>{settings.quietHours.enabled ? `No notifications from ${settings.quietHours.from} to ${settings.quietHours.until}.` : 'Notifications can come at any time.'}</Note>
          <View style={{ marginTop: space.xl }}>
            <RowGroup>
              <SettingRow icon="clock" label="Change the times" external accessibilityHint="Opens notification settings on the web" onPress={() => openWeb(WEB.notifications)} />
            </RowGroup>
          </View>
        </>
      )}
    </SettingsPage>
  );
}

export function AgentSettingsScreen() {
  const save = useSave();
  return (
    <SettingsPage title="Agents">
      {(settings) => (
        <>
          <SectionLabel title="Before a run" />
          <RowGroup plain>
            {[false, true].map((runWithoutAsking) => (
              <SettingRow
                key={String(runWithoutAsking)}
                label={runWithoutAsking ? 'Run without asking' : 'Ask before run'}
                selected={settings.orchestration.runWithoutAsking === runWithoutAsking}
                onPress={() => {
                  if (settings.orchestration.runWithoutAsking !== runWithoutAsking) save({ orchestration: { runWithoutAsking } }, 'agents');
                }}
              />
            ))}
          </RowGroup>
          <Note>Whether agents ask you before they start a run.</Note>
          <YourAgents />
        </>
      )}
    </SettingsPage>
  );
}

/**
 * The agents signed in on your online computers, with their real logos and
 * plans (as the web's Settings → Agents lists them). Read only: signing in and
 * choosing models happen on the computer and the web.
 */
function YourAgents() {
  const usage = useUsage();
  const plans = usage.data?.plans ?? [];
  if (usage.isPending || plans.length === 0) return null;
  return (
    <>
      <SectionLabel title="On your computers" />
      <RowGroup>
        {plans.map((plan, index) => (
          <SettingRow
            key={`${plan.agent}-${plan.computer?.id ?? ''}-${index}`}
            leading={<AgentLogo engine={plan.agent} size={24} />}
            label={plan.label}
            value={[planLine(plan.plan), plan.computer?.name].filter(Boolean).join(' · ') || undefined}
          />
        ))}
      </RowGroup>
      <Note>Limits and usage for each are in More, under Metrics.</Note>
    </>
  );
}
