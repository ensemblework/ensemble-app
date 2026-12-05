import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { ApiError } from '@/api/client';
import { useDevices, type Device } from '@/api/hub/devices';
import { useAuth } from '@/auth/auth-store';
import { forgetOnThisPhone, signOutAndRevoke, SignOutError } from '@/auth/sign-out';
import { AppText } from '@/components/app-text';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { PillButton, SectionLabel } from '@/screens/more/ui';
import { openWeb, WEB } from '@/screens/more/web';
import { RowGroup, SettingRow } from '@/screens/settings/rows';
import { colors, radius, space } from '@/theme';
import { goBackOr } from '@/utils/go-back';

import { useSheetBottomPadding } from './sheet-padding';

const PLATFORM: Record<string, string> = { darwin: 'Mac', mac: 'Mac', macos: 'Mac', linux: 'Linux', win32: 'Windows', windows: 'Windows' };

/** "Mac", "Linux", "Windows", or the server's name for it. */
export function platformName(platform: string | null | undefined): string {
  if (!platform) return 'Computer';
  return PLATFORM[platform.toLowerCase()] ?? platform;
}

/**
 * Sign out, from design/07-settings/03-sign-out.png: a confirmation over the
 * account sheet. It lists every paired computer (the server does not say
 * which phone paired one), each opening Connected computers on the web,
 * where unpairing happens. Sign out revokes this phone's key on the server,
 * then forgets it here. Computers keep their own keys. The sheet is as tall
 * as its content (`fitToContents`), with Cancel as the way out.
 */
export function SignOutSheet() {
  const devices = useDevices();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const pasted = useAuth((s) => s.kind === 'pasted');
  const cannotList = devices.error instanceof ApiError && (devices.error.status === 401 || devices.error.status === 403);
  const bottom = useSheetBottomPadding();
  const { height } = useWindowDimensions();
  // About four computers; more scroll inside the list.
  const listMax = Math.min(4 * 68 + 4, height * 0.32);

  async function signOut() {
    setBusy(true);
    setFailed(null);
    try {
      await signOutAndRevoke();
    } catch (error) {
      setFailed(error instanceof SignOutError ? error.message : "Couldn't sign out. Try again.");
      setBusy(false);
    }
  }

  return (
    <View style={{ backgroundColor: colors.sheet, paddingHorizontal: space.screen, paddingTop: space.xxl, paddingBottom: bottom }}>
      <AppText variant="title" style={{ color: colors.tx, marginHorizontal: 2 }} accessibilityRole="header">
        Sign out?
      </AppText>
      <AppText variant="lead" style={{ color: colors.tx2, marginTop: space.sm }}>
        Computers paired from this phone keep their own key. Signing out does not unpair them.
      </AppText>

      <SectionLabel title="Paired computers" style={{ marginTop: 22 }} />
      {devices.isPending ? (
        <LoadingSkeleton height={68} radius={radius.xl} />
      ) : cannotList ? (
        <AppText variant="callout" style={{ color: colors.mu }}>
          This phone signed in with a pasted key, so it cannot list computers. They keep their own keys either way.
        </AppText>
      ) : devices.isError ? (
        <AppText variant="callout" style={{ color: colors.mu }}>
          Couldn&apos;t load the computers. They keep their own keys either way.
        </AppText>
      ) : devices.data.length === 0 ? (
        <AppText variant="callout" style={{ color: colors.mu }}>
          No computers are paired.
        </AppText>
      ) : (
        <>
          {/* The sheet is as tall as its content: a long list scrolls, so Sign out and Cancel stay in reach. */}
          <ScrollView style={{ maxHeight: listMax, flexGrow: 0 }} bounces={false} showsVerticalScrollIndicator>
            <RowGroup>
              {devices.data.map((device: Device) => (
                <SettingRow
                  key={device.id}
                  icon="computer"
                  label={device.name}
                  subtitle={`${platformName(device.platform)} · Unpair on the web`}
                  external
                  accessibilityHint="Opens Connected computers on the web"
                  onPress={() => openWeb(WEB.computers)}
                />
              ))}
            </RowGroup>
          </ScrollView>
          <AppText variant="note" style={{ color: colors.mu, marginTop: 14 }}>Opens Connected computers on the web.</AppText>
        </>
      )}

      {pasted ? (
        <AppText variant="note" style={{ marginTop: space.lg }}>
          This phone signed in with a pasted key. Signing out forgets it here; it keeps working anywhere else it is used until you delete it on the web: Settings, Editors.
        </AppText>
      ) : null}

      {failed ? (
        <View style={{ marginTop: space.lg, gap: space.sm }}>
          <AppText variant="callout" style={{ color: colors.red }}>
            {failed} Try again, or sign out on this phone only and remove the phone on the web: Settings, Connections, Signed-in phones.
          </AppText>
          <PillButton label="Sign out on this phone only" onPress={() => void forgetOnThisPhone()} />
        </View>
      ) : null}

      <View style={{ gap: 10, marginTop: 28 }}>
        <PillButton label={busy ? 'Signing out…' : 'Sign out'} tone="danger" size="lg" busy={busy} onPress={() => void signOut()} />
        <PillButton label="Cancel" tone="light" size="lg" disabled={busy} onPress={() => goBackOr()} />
      </View>
    </View>
  );
}
