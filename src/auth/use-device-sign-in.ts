import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';

import { queryClient } from '@/api/query-client';

import { useAuth } from './auth-store';
import { afterPoll, waitingStep, type SignInStep } from './device-flow';
import { pollDeviceSignIn, startDeviceSignIn, startErrorMessage } from './device-flow-api';

/** How long "Signed in" shows before the app opens. */
const APPROVED_PAUSE_MS = 1_500;

type Waiting = Extract<SignInStep, { kind: 'waiting' }>;

/**
 * Runs the phone sign-in: start, then poll every `interval` seconds (longer
 * after `slow_down`) until the code is approved, declined or expired. Each
 * `start()` cancels the previous attempt. On approval the key goes to the
 * Keychain at once, "Signed in" shows, then the app opens.
 */
export function useDeviceSignIn() {
  const [step, setStep] = useState<SignInStep>({ kind: 'start' });
  const attempt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const request = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    attempt.current += 1;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    request.current?.abort();
    request.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  const start = useCallback(async () => {
    cancel();
    const id = attempt.current;

    function schedule(waiting: Waiting, delayMs: number) {
      timer.current = setTimeout(() => void poll(waiting), delayMs);
    }

    async function poll(waiting: Waiting) {
      if (id !== attempt.current) return;
      const controller = new AbortController();
      request.current = controller;
      const result = await pollDeviceSignIn(waiting.code.deviceCode, controller.signal);
      if (id !== attempt.current) return;
      const next = afterPoll(waiting, result, Date.now());
      if (next.token) {
        try {
          await useAuth.getState().keepToken(next.token, 'phone');
        } catch {
          setStep({ kind: 'failed', message: 'Could not keep the key on this phone. Try again.' });
          return;
        }
        // From here the approved key is in the Keychain, so the sign-in finishes even if
        // "Paste a key instead" was tapped during the write: a saved key is never left unused.
        if (process.env.EXPO_OS === 'ios') WebBrowser.dismissBrowser().catch(() => undefined);
        // A new account starts from an empty cache (a 401 sign-out does not clear it).
        queryClient.clear();
        setStep(next.step);
        setTimeout(() => useAuth.getState().finishSignIn(), APPROVED_PAUSE_MS);
        return;
      }
      setStep(next.step);
      if (next.step.kind === 'waiting' && next.delayMs !== undefined) schedule(next.step, next.delayMs);
    }

    setStep({ kind: 'starting' });
    try {
      const code = await startDeviceSignIn();
      if (id !== attempt.current) return;
      const waiting = waitingStep(code, Date.now());
      setStep(waiting);
      schedule(waiting, waiting.intervalMs);
    } catch (error) {
      if (id !== attempt.current) return;
      setStep({ kind: 'start', error: startErrorMessage(error) });
    }
  }, [cancel]);

  /** Back to the first screen (and stop polling). */
  const reset = useCallback(() => {
    cancel();
    setStep({ kind: 'start' });
  }, [cancel]);

  return { step, start, reset, cancel };
}
