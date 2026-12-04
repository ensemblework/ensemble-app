import { Stack } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Alert, ScrollView, TextInput, View } from 'react-native';

import { ApiError } from '@/api/client';
import { useDevices } from '@/api/hub/devices';
import { connectionsLabel, quietHoursLabel, THEME_LABEL, useAccountSettings, useUpdateSettings, type Settings, type SettingsPatch } from '@/api/hub/settings';
import { useShell } from '@/api/hub/shell';
import { AppText } from '@/components/app-text';
import { GlassButton } from '@/components/glass-button';
import type { IconName } from '@/components/icon';
import { usePhoneSettings } from '@/stores/phone-settings';
import { ScreenTitle, SearchField, SectionLabel } from '@/screens/more/ui';
import { openWeb, showActionSheet, WEB } from '@/screens/more/web';
import { colors, space, type } from '@/theme';
import { goBackOr } from '@/utils/go-back';

import { RowGroup, SettingRow, SettingSwitch } from './rows';

type Row = { key: string; icon: IconName; label: string; value?: string; onPress?: () => void; trailing?: ReactNode; hint?: string };

/**
 * Settings, from design/07-settings/02-settings.png. Opened only from the
 * account sheet. Account settings read and write `/api/settings` (the same
 * settings as the web); rows the phone has no screen for open that part of
 * Settings on the web. "Show terminal in threads" is saved on this phone only.
 */
export function SettingsScreen() {
  const shell = useShell();
  const account = useAccountSettings();
  const devices = useDevices();
  const update = useUpdateSettings();
  const terminal = usePhoneSettings((s) => s.showTerminalInThreads);
  const setTerminal = usePhoneSettings((s) => s.setShowTerminalInThreads);
  const [query, setQuery] = useState('');
  const settings = account.data?.settings;

  function save(patch: SettingsPatch, what: string) {
    update.mutate(patch, { onError: (error) => Alert.alert(`Couldn't change ${what}`, error instanceof ApiError ? error.message : 'Check the connection and try again.') });
  }

  function pickTheme(current: Settings['appearance']['theme']) {
    const themes: Settings['appearance']['theme'][] = ['dark', 'light', 'system'];
    showActionSheet({
      title: 'Appearance on the web',
      message: 'The phone app is always dark. This sets the Ensemble web app.',
      actions: themes.map((theme) => ({ label: theme === current ? `${THEME_LABEL[theme]} (now)` : THEME_LABEL[theme], onPress: () => save({ appearance: { theme } }, 'the appearance') })),
    });
  }

  function pickQuiet(quiet: Settings['quietHours']) {
    showActionSheet({
      title: 'Quiet hours',
      message: `No notifications from ${quiet.from} to ${quiet.until}.`,
      actions: [
        quiet.enabled ? { label: 'Turn quiet hours off', onPress: () => save({ quietHours: { enabled: false } }, 'quiet hours') } : { label: 'Turn quiet hours on', onPress: () => save({ quietHours: { enabled: true } }, 'quiet hours') },
        { label: 'Change the times on the web', onPress: () => openWeb(WEB.notifications) },
      ],
    });
  }

  function pickAgents(runWithoutAsking: boolean) {
    showActionSheet({
      title: 'Agents',
      message: 'Whether agents ask before they start a run.',
      actions: [
        { label: runWithoutAsking ? 'Ask before run' : 'Ask before run (now)', onPress: () => save({ orchestration: { runWithoutAsking: false } }, 'agents') },
        { label: runWithoutAsking ? 'Run without asking (now)' : 'Run without asking', onPress: () => save({ orchestration: { runWithoutAsking: true } }, 'agents') },
      ],
    });
  }

  const firstComputer = devices.data?.find((d) => d.online)?.name ?? devices.data?.[0]?.name;

  const groups = useMemo<{ title: string; rows: Row[]; note?: string }[]>(
    () => [
      {
        title: 'Personal',
        rows: [
          { key: 'account', icon: 'person', label: 'Account', value: shell.data?.user.name, onPress: () => openWeb(WEB.account), hint: 'Opens on the web' },
          { key: 'appearance', icon: 'appearance', label: 'Appearance', value: settings ? THEME_LABEL[settings.appearance.theme] : undefined, onPress: settings ? () => pickTheme(settings.appearance.theme) : undefined },
          { key: 'notifications', icon: 'bell', label: 'Notifications', value: settings ? quietHoursLabel(settings.quietHours) : undefined, onPress: settings ? () => pickQuiet(settings.quietHours) : undefined },
        ],
      },
      {
        title: 'AI',
        note: 'Advanced. Adds a Terminal tab to agent threads. Off by default.',
        rows: [
          { key: 'assistant', icon: 'model', label: 'Assistant', value: settings?.assistant.model ?? undefined, onPress: () => openWeb(WEB.assistant), hint: 'Opens on the web' },
          {
            key: 'agents',
            icon: 'terminal',
            label: 'Agents',
            value: settings ? (settings.orchestration.runWithoutAsking ? 'Run without asking' : 'Ask before run') : undefined,
            onPress: settings ? () => pickAgents(settings.orchestration.runWithoutAsking) : undefined,
          },
          {
            key: 'terminal',
            icon: 'terminal',
            label: 'Show terminal in threads',
            trailing: <SettingSwitch label="Show terminal in threads" value={terminal} onValueChange={setTerminal} />,
          },
        ],
      },
      {
        title: 'Workspace',
        rows: [
          { key: 'computers', icon: 'computer', label: 'Computers', value: firstComputer, onPress: () => openWeb(WEB.computers), hint: 'Opens Connected computers on the web' },
          { key: 'connections', icon: 'link', label: 'Connections', value: account.data ? connectionsLabel(account.data.connectors) : undefined, onPress: () => openWeb(WEB.connections), hint: 'Opens on the web' },
          { key: 'spaces', icon: 'group', label: 'Spaces & sharing', onPress: () => openWeb(WEB.spaces), hint: 'Opens on the web' },
        ],
      },
    ],
    // The pickers read the latest settings when the row is pressed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shell.data, settings, account.data, firstComputer, terminal, setTerminal],
  );

  const q = query.trim().toLowerCase();
  const shown = groups.map((group) => ({ ...group, rows: group.rows.filter((row) => !q || row.label.toLowerCase().includes(q) || group.title.toLowerCase().includes(q)) })).filter((group) => group.rows.length > 0);

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: true,
          headerShadowVisible: false,
          headerTitle: '',
          headerLeft: () => <GlassButton icon="back" label="Back" onPress={() => goBackOr()} />,
          contentStyle: { backgroundColor: colors.bg },
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 80 }} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
        <ScreenTitle title="Settings" />
        <View style={{ paddingHorizontal: space.screen, paddingTop: space.xl }}>
          <SearchField>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search settings"
              placeholderTextColor={colors.mu2}
              accessibilityLabel="Search settings"
              autoCorrect={false}
              returnKeyType="search"
              style={{ ...type.settingLabel, flex: 1 }}
            />
          </SearchField>

          {account.isError ? (
            <AppText variant="callout" style={{ color: colors.mu, marginTop: space.lg }} onPress={() => void account.refetch()}>
              Couldn&apos;t load your account settings. Tap to try again.
            </AppText>
          ) : null}

          {shown.map((group) => (
            <View key={group.title}>
              <SectionLabel title={group.title} />
              <RowGroup>
                {group.rows.map((row) => (
                  <SettingRow key={row.key} icon={row.icon} label={row.label} value={row.value} onPress={row.onPress} trailing={row.trailing} accessibilityHint={row.hint} busy={!row.trailing && account.isPending && row.key !== 'account' && row.key !== 'computers' && row.key !== 'spaces'} />
                ))}
              </RowGroup>
              {group.note && group.rows.some((row) => row.key === 'terminal') ? (
                <AppText variant="caption" style={{ color: colors.mu, marginTop: space.sm, marginHorizontal: 6 }}>{group.note}</AppText>
              ) : null}
            </View>
          ))}
          {shown.length === 0 ? (
            <AppText variant="callout" style={{ color: colors.mu, marginTop: space.xxl, textAlign: 'center' }}>
              No settings match.
            </AppText>
          ) : null}
        </View>
      </ScrollView>
    </>
  );
}
