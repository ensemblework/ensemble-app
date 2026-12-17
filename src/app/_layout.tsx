import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLiveEvents } from '@/api/live-events';
import { usePendingTurns } from '@/api/node/messages';
import { queryClient } from '@/api/query-client';
import { useAuth } from '@/auth/auth-store';
import { useForgetDataOnSignOut } from '@/auth/sign-out';
import { modalCardOptions, useModalCard } from '@/components/modal-frame';
import { noteTouch } from '@/components/popover';
import { PreviewInsets } from '@/components/preview-insets';
import { pushOptions, sheetOptions, stackDefaults } from '@/components/tab-stack-options';
import { useTabletRotation } from '@/components/tablet-rotation';
import { colors } from '@/theme';

void SplashScreen.preventAutoHideAsync();

/**
 * A screen opened by a link or as the first screen (`/settings`, `/needs-me/:id`,
 * a file) gets `index` under it, so back and close land on Today: `index`
 * redirects there once it is shown again.
 */
export const unstable_settings = { anchor: 'index' };

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, text: colors.tx, border: colors.line, primary: colors.accent },
};

/**
 * Root: providers, the sign-in gate, and the screens that open over the tabs.
 * How each one opens follows the navigation rules in docs/SYSTEM_DESIGN.md §3:
 * drill-ins push from the side with the native back button (Settings and its
 * pages, Needs me and a request, Pair a computer); quick sheets come up from
 * the bottom with a grabber and a Close or Cancel (account, Sign out, New
 * thread, a file); multi-step create is a modal with its own Close (Create).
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
  // Android shows the modals full screen, edge to edge: their content starts below the status bar.
  const statusBar = useSafeAreaInsets().top;
  const modalTop = process.env.EXPO_OS === 'android' ? statusBar : 0;
  // Android tablets: those modals are a centred card instead, as iPadOS's page sheet (src/components/modal-frame.tsx).
  const modalCard = useModalCard() !== null;

  if (status === 'loading') return null;
  // Mock mode starts signed in (src/auth/auth-store.ts) and can sign out and in again.
  const signedIn = status === 'signed-in';

  return (
    // Every touch is noted, so a menu that opens from it can open beside it on an iPad (src/components/popover.ts).
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }} onTouchStart={noteTouch}>
      <KeyboardProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider value={theme}>
            <StatusBar style="light" />
            <LiveEvents />
            <TabletRotation />
            {/* Web preview only: a device's status bar and home indicator (src/components/preview-insets.tsx). */}
            <PreviewInsets>
              <Stack screenOptions={{ ...stackDefaults, headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
                <Stack.Protected guard={signedIn}>
                  <Stack.Screen name="index" />
                  <Stack.Screen name="(tabs)" />
                  {/* Drill-ins: slide in from the side, native back (docs/SYSTEM_DESIGN.md §3). */}
                  <Stack.Screen name="settings/index" options={pushOptions} />
                  <Stack.Screen name="settings/appearance" options={pushOptions} />
                  <Stack.Screen name="settings/notifications" options={pushOptions} />
                  <Stack.Screen name="settings/agents" options={pushOptions} />
                  <Stack.Screen name="settings/handwriting" options={pushOptions} />
                  {/* Writing with a finger in a box is not a swipe back. */}
                  <Stack.Screen name="settings/teach-handwriting" options={{ ...pushOptions, fullScreenGestureEnabled: false }} />
                  <Stack.Screen name="needs-me/index" options={pushOptions} />
                  <Stack.Screen name="needs-me/[id]" options={pushOptions} />
                  <Stack.Screen name="pair-computer" options={pushOptions} />
                  {/* Quick sheets: grabber, as tall as their content, and a Close or Cancel button. */}
                  <Stack.Screen name="account" options={sheetOptions} />
                  <Stack.Screen name="sign-out" options={sheetOptions} />
                  {/* Create: a multi-step modal with its own Close. New thread: a tall sheet with its own Close. */}
                  <Stack.Screen name="create" options={modalCardOptions(modalCard, colors.bg, modalTop)} />
                  {/* A page sheet, not a form sheet: New thread drew empty in a form sheet on the iPhone (react-native-screens resizes a form sheet's first scroll view to the sheet's frame). */}
                  <Stack.Screen name="new-thread" options={modalCardOptions(modalCard, colors.sheet, modalTop)} />
                  {/* Assign to an agent (run profiles, then custom): a page sheet with its own Close, like New thread. */}
                  <Stack.Screen name="assign" options={modalCardOptions(modalCard, colors.sheet, modalTop)} />
                  {/* The view-only file sheet draws its own Close and Share. */}
                  <Stack.Screen name="file/[id]" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], sheetGrabberVisible: true, contentStyle: { backgroundColor: colors.sheet } }} />
                  {/* A file with pen ink on it (a tablet): pushed full screen, with the native back button. */}
                  <Stack.Screen name="annotate/[id]" options={pushOptions} />
                  <Stack.Screen name="dev" />
                </Stack.Protected>
                <Stack.Protected guard={!signedIn}>
                  <Stack.Screen name="sign-in" />
                </Stack.Protected>
              </Stack>
            </PreviewInsets>
          </ThemeProvider>
        </QueryClientProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

function LiveEvents() {
  useLiveEvents();
  // Node chats: a message waiting for its node is followed up, and ends on time, whichever screen is open.
  usePendingTurns();
  return null;
}

/** Its own component: it reads the window, so a Stage Manager resize re-renders only this, not the root layout. */
function TabletRotation() {
  useTabletRotation();
  return null;
}
