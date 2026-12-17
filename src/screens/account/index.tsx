import { router, type Href } from 'expo-router';
import { View } from 'react-native';

import { ApiError } from '@/api/client';
import { useDevices } from '@/api/hub/devices';
import { quietHoursLabel, useAccountSettings } from '@/api/hub/settings';
import { useMe } from '@/api/hub/shell';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { GlassButton } from '@/components/glass-button';
import { RowGroup, SettingRow } from '@/screens/settings/rows';
import { openLink } from '@/screens/more/web';
import { colors, space } from '@/theme';
import { goBackOr } from '@/utils/go-back';

import { useSheetBottomPadding } from './sheet-padding';

const HELP_URL = 'https://docs.ensemblework.com';

/**
 * Leave the sheet, then slide `href` in from the side over the tabs. Settings,
 * its Notifications page and Pair a computer are places to drill into, so
 * they push with a back button instead of stacking another sheet
 * (docs/SYSTEM_DESIGN.md §3).
 */
function openFromSheet(href: Href) {
  goBackOr();
  router.push(href);
}

/**
 * Account sheet, from design/07-settings/01-avatar-sheet.png. Opened by the
 * avatar on Today, Agents, Node, Pages and More: the only way into Settings.
 * The sheet is as tall as its rows (`fitToContents` in `src/app/_layout.tsx`)
 * and has a Close button as well as the grabber. The server has no plan
 * field, so the line under the name is the email.
 */
export function AccountSheet() {
  const me = useMe();
  const devices = useDevices();
  const settings = useAccountSettings();
  const bottom = useSheetBottomPadding();
  // A pasted full key cannot list computers (403); then the count is left out.
  const paired = devices.data ? `${devices.data.length} paired` : undefined;
  const noDevices = devices.error instanceof ApiError && (devices.error.status === 401 || devices.error.status === 403);

  return (
    <View style={{ backgroundColor: colors.sheet, paddingHorizontal: 18, paddingTop: space.xxl, paddingBottom: bottom, gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: space.sm, marginHorizontal: 2 }}>
        <Avatar kind="person" initial={me?.initials ?? ''} avatar={me?.avatar} size={56} />
        <View style={{ flex: 1 }}>
          <AppText variant="sheetName" style={{ color: colors.tx }} numberOfLines={1}>
            {me?.name ?? ' '}
          </AppText>
          <AppText variant="small" style={{ color: colors.mu, marginTop: 2 }} numberOfLines={1}>
            {me?.email ?? ' '}
          </AppText>
        </View>
        <GlassButton icon="close" label="Close" onPress={() => goBackOr()} />
      </View>
      <RowGroup>
        <SettingRow icon="settings" label="Settings" onPress={() => openFromSheet('/settings')} />
        <SettingRow icon="computer" accent="blue" label="Pair a computer" value={noDevices ? undefined : paired} onPress={() => openFromSheet('/pair-computer')} />
        <SettingRow
          icon="bell"
          accent="red"
          label="Notifications"
          value={settings.data ? quietHoursLabel(settings.data.settings.quietHours) : undefined}
          onPress={() => openFromSheet('/settings/notifications')}
        />
      </RowGroup>
      <RowGroup>
        <SettingRow icon="help" accent="green" label="Help & feedback" external accessibilityHint="Opens the Ensemble docs" onPress={() => openLink(HELP_URL)} />
        <SettingRow icon="signOut" label="Sign out" tone="danger" onPress={() => router.push('/sign-out')} />
      </RowGroup>
    </View>
  );
}
