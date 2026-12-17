import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { useDevices } from '@/api/hub/devices';
import { assistantModelLabel, connectionsLabel, quietHoursLabel, THEME_LABEL, useAccountSettings } from '@/api/hub/settings';
import { useModuleOn, useShell } from '@/api/hub/shell';
import { AppText } from '@/components/app-text';
import type { IconName } from '@/components/icon';
import { readableContent } from '@/components/readable-column';
import { setDeviceDrawingTools, useDeviceDrawingToolsOn } from '@/stores/drawing-tools';
import { usePhoneSettings } from '@/stores/phone-settings';
import { ScreenTitle, SearchField, SectionLabel } from '@/screens/more/ui';
import { openWeb, WEB } from '@/screens/more/web';
import { colors, space, type Tone } from '@/theme';

import { RowGroup, SettingRow, SettingSwitch } from './rows';

type Row = { key: string; icon: IconName; accent?: Tone; label: string; value?: string; onPress?: () => void; trailing?: ReactNode; hint?: string; external?: boolean };

/**
 * Settings, from design/07-settings/02-settings.png. Opened only from the
 * account sheet; it slides in from the side with the native back button
 * (`src/app/_layout.tsx`). Appearance, Notifications and Agents push their
 * own page (`src/screens/settings/pages.tsx`), which reads and writes
 * `/api/settings` (the same settings as the web); rows the phone has no page
 * for open that part of Settings on the web and say so with the open-outside
 * mark. "Show terminal in threads" is saved on this phone only.
 */
export function SettingsScreen() {
  const shell = useShell();
  const drawingsOn = useModuleOn('drawings');
  const account = useAccountSettings();
  const devices = useDevices();
  const terminal = usePhoneSettings((s) => s.showTerminalInThreads);
  const setTerminal = usePhoneSettings((s) => s.setShowTerminalInThreads);
  const drawingTools = useDeviceDrawingToolsOn();
  const [query, setQuery] = useState('');
  const settings = account.data?.settings;

  const firstComputer = devices.data?.find((d) => d.online)?.name ?? devices.data?.[0]?.name;

  const groups = useMemo<{ title: string; rows: Row[]; note?: string; noteFor?: string }[]>(
    () => [
      {
        title: 'Personal',
        rows: [
          { key: 'account', icon: 'person', accent: 'blue', label: 'Account', value: shell.data?.user.name, onPress: () => openWeb(WEB.account), hint: 'Opens on the web', external: true },
          { key: 'appearance', icon: 'appearance', accent: 'purple', label: 'Appearance', value: settings ? THEME_LABEL[settings.appearance.theme] : undefined, onPress: () => router.push('/settings/appearance') },
          { key: 'notifications', icon: 'bell', accent: 'red', label: 'Notifications', value: settings ? quietHoursLabel(settings.quietHours) : undefined, onPress: () => router.push('/settings/notifications') },
          // Where a hand is taught with the Pencil (with drawing on in this space and drawing tools shown on this device).
          ...(drawingsOn && drawingTools ? [{ key: 'handwriting', icon: 'inkPen' as const, accent: 'green' as const, label: 'Handwriting', onPress: () => router.push('/settings/handwriting') }] : []),
        ],
      },
      {
        title: 'AI',
        note: 'Advanced. Adds a Terminal tab to agent threads. Off by default.',
        noteFor: 'terminal',
        rows: [
          { key: 'assistant', icon: 'ensemble', label: 'Assistant', value: settings ? assistantModelLabel(settings.assistant) : undefined, onPress: () => openWeb(WEB.assistant), hint: 'Opens on the web', external: true },
          {
            key: 'agents',
            icon: 'ensemble',
            label: 'Agents',
            value: settings ? (settings.orchestration.runWithoutAsking ? 'Run without asking' : 'Ask before run') : undefined,
            onPress: () => router.push('/settings/agents'),
          },
          {
            key: 'terminal',
            icon: 'terminal',
            accent: 'green',
            label: 'Show terminal in threads',
            trailing: <SettingSwitch label="Show terminal in threads" value={terminal} onValueChange={setTerminal} />,
          },
        ],
      },
      // Pen and drawing tools are this device's alone, kept on it (src/stores/drawing-tools.ts): shown whenever the space
      // has drawings, whatever the switch, so they can be turned back on after Handwriting and every Draw button went.
      ...(drawingsOn
        ? [
            {
              title: 'This device',
              note: 'Draw buttons, pen writing, Annotate and writing spaces. Only this device: ink made on your other devices still shows here, and the assistant can still write or draw like you.',
              noteFor: 'drawing-tools',
              rows: [
                {
                  key: 'drawing-tools',
                  icon: 'draw' as const,
                  accent: 'purple' as const,
                  // Under "This device"; the switch says it whole to VoiceOver.
                  label: 'Pen and drawing tools',
                  trailing: <SettingSwitch label="Pen and drawing tools on this device" value={drawingTools} onValueChange={setDeviceDrawingTools} />,
                },
              ],
            },
          ]
        : []),
      {
        title: 'Workspace',
        rows: [
          { key: 'computers', icon: 'computer', accent: 'blue', label: 'Computers', value: firstComputer, onPress: () => openWeb(WEB.computers), hint: 'Opens Connected computers on the web', external: true },
          { key: 'connections', icon: 'link', accent: 'green', label: 'Connections', value: account.data ? connectionsLabel(account.data.connectors) : undefined, onPress: () => openWeb(WEB.connections), hint: 'Opens on the web', external: true },
          { key: 'spaces', icon: 'group', accent: 'purple', label: 'Spaces & sharing', onPress: () => openWeb(WEB.spaces), hint: 'Opens on the web', external: true },
        ],
      },
    ],
    [shell.data, settings, account.data, firstComputer, terminal, setTerminal, drawingsOn, drawingTools],
  );

  const q = query.trim().toLowerCase();
  const shown = groups.map((group) => ({ ...group, rows: group.rows.filter((row) => !q || row.label.toLowerCase().includes(q) || group.title.toLowerCase().includes(q)) })).filter((group) => group.rows.length > 0);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={[readableContent, { paddingBottom: 80 }]} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
      <ScreenTitle title="Settings" />
      <View style={{ paddingHorizontal: space.screen, paddingTop: space.xl }}>
        <SearchField value={query} onChangeText={setQuery} placeholder="Search settings" />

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
                <SettingRow
                  key={row.key}
                  icon={row.icon}
                  accent={row.accent}
                  label={row.label}
                  value={row.value}
                  onPress={row.onPress}
                  trailing={row.trailing}
                  external={row.external}
                  accessibilityHint={row.hint}
                  busy={!row.trailing && account.isPending && row.key !== 'account' && row.key !== 'computers' && row.key !== 'spaces'}
                />
              ))}
            </RowGroup>
            {group.note && group.rows.some((row) => row.key === group.noteFor) ? (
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
  );
}
