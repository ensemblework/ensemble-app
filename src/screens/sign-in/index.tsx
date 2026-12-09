import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { config } from '@/api/config';
import { displayCode, shortUrl, type SignInStep } from '@/auth/device-flow';
import { setMockOutcome, signInWithKey, type MockOutcome } from '@/auth/device-flow-api';
import { useDeviceSignIn } from '@/auth/use-device-sign-in';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { Icon } from '@/components/icon';
import { formContent } from '@/components/readable-column';
import { CodeCard } from '@/screens/account/code-card';
import { PillButton, TextButton } from '@/screens/more/ui';
import { colors, radius, space, type } from '@/theme';
import { haptics } from '@/utils/haptics';
import { personInitials } from '@/utils/person-avatar';

/**
 * Sign in, from design/07-settings/05 to 10: the phone sign-in (device flow
 * with a `mobile` key; docs/SYSTEM_DESIGN.md section 4, "Stage 2") and, as
 * the fallback, a pasted key. The web page does not come back to the app:
 * this screen waits and polls until the code is approved, declined or expired.
 *
 * Mock mode steps through with a fake code; `/sign-in?mock=denied` or
 * `?mock=expired` shows those ends.
 */
export function SignInScreen() {
  const params = useLocalSearchParams<{ mock?: string }>();
  const { step, start, reset } = useDeviceSignIn();
  const [pasting, setPasting] = useState(false);
  const insets = useSafeAreaInsets();

  // VoiceOver hears how the sign-in ended (live regions are Android only).
  useEffect(() => {
    const said = { approved: 'Signed in', denied: 'Not approved. This sign-in was declined.', expired: 'Code expired.', failed: "Couldn't sign in." } as const;
    if (step.kind in said) AccessibilityInfo.announceForAccessibility(said[step.kind as keyof typeof said]);
    if (step.kind === 'approved') haptics.success();
    else if (step.kind === 'denied' || step.kind === 'expired') haptics.warning();
    else if (step.kind === 'failed') haptics.error();
  }, [step.kind]);

  useEffect(() => {
    if (config.useMocks && (params.mock === 'denied' || params.mock === 'expired' || params.mock === 'approved')) setMockOutcome(params.mock as MockOutcome);
  }, [params.mock]);

  return (
    <KeyboardAwareScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[formContent, { flexGrow: 1, paddingHorizontal: space.screen, paddingTop: insets.top + 72, paddingBottom: insets.bottom + 40 }]}
      keyboardShouldPersistTaps="handled">
      {pasting ? (
        <PasteKey
          onUseCode={() => {
            setPasting(false);
            reset();
          }}
        />
      ) : (
        <DeviceFlow
          step={step}
          onStart={() => void start()}
          onPaste={() => {
            reset();
            setPasting(true);
          }}
          onCancel={reset}
        />
      )}
    </KeyboardAwareScrollView>
  );
}

function Title({ children }: { children: string }) {
  return (
    <AppText variant="largeTitle" accessibilityRole="header">
      {children}
    </AppText>
  );
}

function Lead({ children, tone }: { children: string; tone?: 'error' }) {
  return <AppText variant="lead" style={{ color: tone === 'error' ? colors.red : colors.tx2, marginTop: space.sm }}>{children}</AppText>;
}

function Mark({ ok }: { ok: boolean }) {
  return (
    <View
      accessible
      accessibilityLabel={ok ? 'Signed in' : 'Not signed in'}
      style={{
        width: 56,
        height: 56,
        borderRadius: radius.capsule,
        marginBottom: space.lg,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: ok ? colors.greenSoft : colors.redSoft,
        borderWidth: ok ? 1.5 : 0,
        borderColor: colors.greenLine,
      }}>
      <Icon name={ok ? 'check' : 'close'} size={26} color={ok ? colors.green : colors.red} />
    </View>
  );
}

function DeviceFlow({ step, onStart, onPaste, onCancel }: { step: SignInStep; onStart: () => void; onPaste: () => void; onCancel: () => void }) {
  switch (step.kind) {
    case 'start':
    case 'starting':
      return (
        <View>
          <Title>Ensemble</Title>
          <Lead>Approve this phone on the web. This screen waits until you do.</Lead>
          {step.kind === 'start' && step.error ? <Lead tone="error">{step.error}</Lead> : null}
          <PillButton label="Sign in" tone="light" size="lg" busy={step.kind === 'starting'} style={{ marginTop: 28 }} onPress={onStart} />
          <TextButton label="Paste a key instead" onPress={onPaste} />
        </View>
      );
    case 'waiting': {
      const minutes = Math.max(1, Math.round((step.code.expiresIn ?? 600) / 60));
      const url = config.useMocks ? `${config.webUrl}/link` : step.code.verificationUriComplete;
      return (
        <View>
          <Title>Approve this phone</Title>
          <Lead>Confirm this code on the Ensemble web app. This screen waits until you approve it.</Lead>
          <CodeCard code={displayCode(step.code.userCode)} />
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Open Ensemble on the web"
            accessibilityHint="Opens the approval page in the browser"
            onPress={() => {
              haptics.tap();
              void WebBrowser.openBrowserAsync(url).catch(() => undefined);
            }}
            style={({ pressed }) => ({
              marginTop: space.md,
              minHeight: 52,
              borderRadius: radius.md,
              borderCurve: 'continuous',
              backgroundColor: pressed ? colors.s2 : colors.s1,
              borderWidth: 1,
              borderColor: colors.line,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.md,
              paddingHorizontal: space.lg,
            })}>
            <Icon name="globe" size={18} color={colors.tx2} />
            <AppText variant="listTitle" style={{ flex: 1, color: colors.tx }}>Open Ensemble on the web</AppText>
            {/* It opens the web, so the open-outside mark, not a chevron (docs/SYSTEM_DESIGN.md §3). */}
            <Icon name="openExternal" size={15} color={colors.tx2} />
          </Pressable>
          <AppText variant="meta" style={{ color: colors.mu, marginTop: space.sm, marginHorizontal: 4 }}>{shortUrl(step.code.verificationUri)}</AppText>
          <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 26 }}>
            <ActivityIndicator size="small" color={colors.tx} />
            <AppText variant="itemTitle" style={{ color: colors.tx2 }}>Waiting for approval</AppText>
          </View>
          <AppText variant="small" style={{ color: colors.mu, marginTop: 14, textAlign: 'center' }}>
            This code lasts {minutes} {minutes === 1 ? 'minute' : 'minutes'}.
          </AppText>
          <TextButton label="Paste a key instead" onPress={onPaste} />
          {/* Every step has a way back: this one stops waiting and returns to the start. */}
          <TextButton label="Cancel" onPress={onCancel} />
        </View>
      );
    }
    case 'approved':
      return (
        <View accessibilityLiveRegion="polite">
          <Mark ok />
          <Title>Signed in</Title>
          <Lead>This phone now has its own key.</Lead>
          <View
            style={{
              marginTop: 22,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              backgroundColor: colors.s1,
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: radius.xl,
              borderCurve: 'continuous',
              paddingHorizontal: space.lg,
              paddingVertical: 14,
            }}>
            <Avatar kind="person" initial={personInitials(step.account.name, step.account.email) || 'A'} size={52} />
            <View style={{ flex: 1 }}>
              <AppText variant="headline" style={{ color: colors.tx }} numberOfLines={1}>
                {step.account.name}
              </AppText>
              <AppText variant="small" style={{ color: colors.mu, marginTop: 2 }} numberOfLines={1}>
                {step.account.email}
              </AppText>
            </View>
          </View>
        </View>
      );
    case 'expired':
    case 'denied':
    case 'failed':
      return (
        <View accessibilityLiveRegion="polite">
          <Mark ok={false} />
          <Title>{step.kind === 'expired' ? 'Code expired' : step.kind === 'denied' ? 'Not approved' : "Couldn't sign in"}</Title>
          <Lead>{step.kind === 'expired' ? 'This code has expired. Ask for a new one.' : step.kind === 'denied' ? 'This sign-in was declined.' : step.message}</Lead>
          <PillButton label="Try again" tone="light" size="lg" style={{ marginTop: 28 }} onPress={onStart} />
          <TextButton label="Paste a key instead" onPress={onPaste} />
        </View>
      );
  }
}

/** The fallback: a key from the web app (Settings, Editors). It is never shown or logged. */
function PasteKey({ onUseCode }: { onUseCode: () => void }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const problem = await signInWithKey(key);
    // On success this screen goes away; on failure the pasted key stays in the field.
    if (problem) {
      haptics.error();
      setError(problem);
      setBusy(false);
    }
  }

  return (
    <View>
      <Title>Paste a key</Title>
      <Lead>From the web app: Settings, Editors, make a key. It stays on this phone.</Lead>
      <TextInput
        value={key}
        onChangeText={(text) => {
          setKey(text);
          if (error) setError(null);
        }}
        placeholder="ens_…"
        placeholderTextColor={colors.mu2}
        accessibilityLabel="Key"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        secureTextEntry
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
        style={{
          height: 52,
          marginTop: 22,
          borderRadius: radius.md,
          borderCurve: 'continuous',
          backgroundColor: colors.s1,
          borderWidth: 1,
          borderColor: error ? colors.redLine : colors.line,
          paddingHorizontal: space.lg,
          ...type.keyInput,
        }}
      />
      {error ? <Lead tone="error">{error}</Lead> : null}
      <PillButton label={busy ? 'Checking…' : 'Sign in'} tone="light" size="lg" busy={busy} disabled={!key.trim()} style={{ marginTop: space.xxl }} onPress={() => void submit()} />
      <TextButton label="Use a code instead" onPress={onUseCode} />
    </View>
  );
}
