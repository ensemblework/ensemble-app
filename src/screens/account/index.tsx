import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { ApiError } from '@/api/client';
import { useDevices } from '@/api/hub/devices';
import { quietHoursLabel, useAccountSettings } from '@/api/hub/settings';
import { useShell } from '@/api/hub/shell';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { RowGroup, SettingRow } from '@/screens/settings/rows';
import { openLink, openWeb, WEB } from '@/screens/more/web';
import { colors, space } from '@/theme';

const HELP_URL = 'https://docs.ensemblework.com';

/**
 * Account sheet, from design/07-settings/01-avatar-sheet.png. Opened by the
 * "A" avatar on Today, Agents, Node and More: the only way into Settings.
 * The server has no plan field, so the line under the name is the email.
 */
export function AccountSheet() {
  const shell = useShell();
  const devices = useDevices();
  const settings = useAccountSettings();
  const user = shell.data?.user;
  const initial = user?.name.trim().charAt(0).toUpperCase() || 'A';
  // A pasted full key cannot list computers (403); then the count is left out.
  const paired = devices.data ? `${devices.data.length} paired` : undefined;
  const noDevices = devices.error instanceof ApiError && (devices.error.status === 401 || devices.error.status === 403);

  return (
    <ScrollView style={{ backgroundColor: colors.sheet }} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: space.xxl, paddingBottom: 40, gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: space.sm, marginHorizontal: 2 }}>
        <Avatar kind="person" initial={initial} size={56} />
        <View style={{ flex: 1 }}>
          <AppText variant="sheetName" style={{ color: colors.tx }} numberOfLines={1}>
            {user?.name ?? ' '}
          </AppText>
          <AppText variant="small" style={{ color: colors.mu, marginTop: 2 }} numberOfLines={1}>
            {user?.email ?? ' '}
          </AppText>
        </View>
      </View>
      <RowGroup>
        <SettingRow icon="settings" label="Settings" onPress={() => router.push('/settings')} />
        <SettingRow icon="computer" label="Pair a computer" value={noDevices ? undefined : paired} onPress={() => router.push('/pair-computer')} />
        <SettingRow
          icon="bell"
          label="Notifications"
          value={settings.data ? quietHoursLabel(settings.data.settings.quietHours) : undefined}
          accessibilityHint="Opens notification settings on the web"
          onPress={() => openWeb(WEB.notifications)}
        />
      </RowGroup>
      <RowGroup>
        <SettingRow icon="help" label="Help & feedback" accessibilityHint="Opens the Ensemble docs" onPress={() => openLink(HELP_URL)} />
        <SettingRow icon="signOut" label="Sign out" tone="danger" onPress={() => router.push('/sign-out')} />
      </RowGroup>
    </ScrollView>
  );
}
