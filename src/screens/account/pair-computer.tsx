import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ApiError } from '@/api/client';
import { formatPairingCode, rawPairingCode, timeLeft, usePairComputer } from '@/api/hub/pairing';
import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { PillButton } from '@/screens/more/ui';
import { openWeb, WEB } from '@/screens/more/web';
import { colors, radius, space } from '@/theme';
import { goBackOr } from '@/utils/go-back';

import { CodeCard } from './code-card';

/**
 * Pair a computer, from design/07-settings/04-pair-computer.png: a 10-minute
 * code from `POST /api/devices/pair`, Copy code, the time left, and the note
 * that the computer keeps its own key after the phone signs out.
 */
export function PairComputerScreen() {
  const pair = usePairComputer();
  const [now, setNow] = useState(() => Date.now());
  const { mutate } = pair;

  useEffect(() => {
    mutate();
  }, [mutate]);

  useEffect(() => {
    if (!pair.data) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [pair.data]);

  const left = pair.data ? timeLeft(pair.data.expiresAt, now) : null;
  const error = pair.error;
  const unverified = error instanceof ApiError && error.code === 'EMAIL_UNVERIFIED';
  const notPhoneKey = error instanceof ApiError && !unverified && (error.status === 401 || error.status === 403);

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
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingHorizontal: space.screen, paddingBottom: 60 }}>
        <AppText variant="largeTitle" accessibilityRole="header">
          Pair a computer
        </AppText>
        <AppText variant="lead" style={{ color: colors.tx2, marginTop: space.xl }}>
          On the computer, open Ensemble and enter this code. It lasts 10 minutes.
        </AppText>

        {pair.isPending || pair.isIdle ? (
          <View style={{ marginTop: 26 }}>
            <LoadingSkeleton height={176} radius={radius.xl} />
          </View>
        ) : pair.data ? (
          <CodeCard
            code={formatPairingCode(pair.data.code)}
            copyValue={rawPairingCode(pair.data.code)}
            dimmed={!left}
            footer={
              left ? (
                <AppText variant="meta" accessibilityLiveRegion="none" style={{ fontVariant: ['tabular-nums'] }}>
                  {left}
                </AppText>
              ) : (
                <View style={{ alignItems: 'center', gap: space.md, alignSelf: 'stretch' }}>
                  <AppText variant="callout" style={{ color: colors.mu }}>
                    This code has expired.
                  </AppText>
                  <PillButton label="New code" tone="light" style={{ alignSelf: 'stretch' }} onPress={() => mutate()} />
                </View>
              )
            }
          />
        ) : unverified ? (
          <View style={{ marginTop: 26, gap: space.md }}>
            <AppText variant="callout">Verify your email before pairing a computer. The link is in the email Ensemble sent you.</AppText>
            <PillButton label="Open Ensemble on the web" onPress={() => openWeb(WEB.account)} />
          </View>
        ) : notPhoneKey ? (
          <AppText variant="callout" style={{ marginTop: 26 }}>
            Pairing needs the phone sign-in. Sign out, then sign in with a code instead of a pasted key.
          </AppText>
        ) : (
          <View style={{ paddingTop: 40 }}>
            <ErrorState title="Couldn't get a code" body={error instanceof ApiError ? error.message : 'Check the connection and try again.'} onRetry={() => mutate()} />
          </View>
        )}

        <AppText variant="note" style={{ color: colors.mu, marginTop: 14 }}>This computer keeps its own key after the phone signs out.</AppText>
      </ScrollView>
    </>
  );
}
