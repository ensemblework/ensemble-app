import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { ZodError } from 'zod';

import { ApiError, apiFetch } from '@/api/client';
import { config } from '@/api/config';
import { ShellSchema } from '@/api/hub/shell';
import { useAuth } from '@/auth/auth-store';
import { AppText } from '@/components/app-text';
import { colors, radius, space } from '@/theme';

/**
 * Sign in (first version): paste a full-access key from the Ensemble web app.
 * The key is checked with `GET /api/shell`, then kept in the Keychain.
 *
 * Next: the phone sign-in (open the web app, approve, the app polls for its
 * `mobile` key). The server side is in ensemblework/ensemble#489; the exact
 * contract is in docs/SYSTEM_DESIGN.md, section 4, "Stage 2".
 */
export default function SignInRoute() {
  const signIn = useAuth((s) => s.signIn);
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const token = key.trim();
    if (!token.startsWith('ens_')) {
      setError('Keys start with ens_.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      useAuth.setState({ token });
      await apiFetch('/api/shell', { schema: ShellSchema });
      await signIn(token);
    } catch (e) {
      useAuth.setState({ token: null });
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) setError('That key was not accepted.');
      else if (e instanceof ApiError) setError(`The server had a problem (${e.status}). Try again in a moment.`);
      else if (e instanceof ZodError) setError('The server sent a response this app could not read.');
      else setError(`Could not reach ${config.apiUrl}.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAwareScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.screen, gap: space.lg }} keyboardShouldPersistTaps="handled">
      <View style={{ gap: space.sm }}>
        <AppText variant="largeTitle">Ensemble</AppText>
        <AppText variant="callout">
          Paste a key from the Ensemble web app: Settings, Editors, make a key. It stays on this phone, in the Keychain.
        </AppText>
      </View>
      <TextInput
        value={key}
        onChangeText={setKey}
        placeholder="ens_…"
        placeholderTextColor={colors.mu}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
        style={{ height: 52, paddingHorizontal: space.lg, borderRadius: radius.md, backgroundColor: colors.s1, color: colors.tx, fontSize: 16 }}
      />
      {error ? (
        <AppText variant="callout" selectable style={{ color: colors.red }}>
          {error}
        </AppText>
      ) : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy || !key}
        onPress={submit}
        style={{ height: 52, borderRadius: radius.capsule, backgroundColor: colors.buttonLight, alignItems: 'center', justifyContent: 'center', opacity: busy || !key ? 0.5 : 1 }}>
        <AppText variant="headline" style={{ color: colors.buttonLightText }}>
          {busy ? 'Checking…' : 'Sign in'}
        </AppText>
      </Pressable>
    </KeyboardAwareScrollView>
  );
}
