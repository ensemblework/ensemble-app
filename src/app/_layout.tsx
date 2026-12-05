import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { useLiveEvents } from '@/api/live-events';
import { queryClient } from '@/api/query-client';
import { useAuth } from '@/auth/auth-store';
import { useForgetDataOnSignOut } from '@/auth/sign-out';
import { colors } from '@/theme';

void SplashScreen.preventAutoHideAsync();

/**
 * A screen opened by a link or as the first screen (`/settings`, `/needs-me`,
 * a file) gets `index` under it, so back and close land on Today: `index`
 * redirects there once it is shown again.
 */
export const unstable_settings = { anchor: 'index' };

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, text: colors.tx, border: colors.line, primary: colors.accent },
};

/**
 * Root: providers, the sign-in gate, and the screens that open over the tabs
 * (Needs me, Settings, the account sheet, New thread, Create, the file viewer).
 */
export default function RootLayout() {
  const status = useAuth((s) => s.status);
  useForgetDataOnSignOut();
  useEffect(() => {
    void useAuth.getState().restore();
  }, []);
  useEffect(() => {
    if (status !== 'loading') void SplashScreen.hideAsync();
  }, [status]);

  if (status === 'loading') return null;
  // Mock mode starts signed in (src/auth/auth-store.ts) and can sign out and in again.
  const signedIn = status === 'signed-in';

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider value={theme}>
            <StatusBar style="light" />
            <LiveEvents />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
              <Stack.Protected guard={signedIn}>
                <Stack.Screen name="index" />
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="needs-me" options={{ presentation: 'modal' }} />
                <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
                <Stack.Screen name="create" options={{ presentation: 'modal' }} />
                <Stack.Screen name="account" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.66], sheetGrabberVisible: true, contentStyle: { backgroundColor: colors.sheet } }} />
                <Stack.Screen name="sign-out" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 0.92], sheetGrabberVisible: true, contentStyle: { backgroundColor: colors.sheet } }} />
                <Stack.Screen name="pair-computer" options={{ presentation: 'modal' }} />
                {/* A page sheet, not a form sheet: New thread drew empty in a form sheet on the iPhone (react-native-screens resizes a form sheet's first scroll view to the sheet's frame). */}
                <Stack.Screen name="new-thread" options={{ presentation: 'modal', contentStyle: { backgroundColor: colors.sheet } }} />
                <Stack.Screen name="file/[id]" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], sheetGrabberVisible: true, contentStyle: { backgroundColor: colors.sheet } }} />
                <Stack.Screen name="dev" />
              </Stack.Protected>
              <Stack.Protected guard={!signedIn}>
                <Stack.Screen name="sign-in" />
              </Stack.Protected>
            </Stack>
          </ThemeProvider>
        </QueryClientProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

function LiveEvents() {
  useLiveEvents();
  return null;
}
