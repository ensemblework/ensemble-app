import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { z, ZodError } from 'zod';

import { ApiError, apiFetch } from '@/api/client';
import { config } from '@/api/config';
import { ShellSchema } from '@/api/hub/shell';
import { queryClient } from '@/api/query-client';
import { mockDeviceCode, mockSignedInAccount } from '@/mocks/settings';

import { useAuth } from './auth-store';
import { classifyPoll, phoneName, type DeviceCode, type PollResult } from './device-flow';

/**
 * The phone sign-in calls (ensemblework/ensemble `apps/hub-api/src/routes/cli-auth.ts`):
 * `POST /api/cli/auth/start` with `scopes: ["mobile"]` alone, then
 * `POST /api/cli/auth/token` until approved. Both are public: no key yet.
 * The key in the token answer is passed straight to the auth store and never logged.
 */

const StartSchema = z
  .object({
    deviceCode: z.string().min(1),
    userCode: z.string().min(1),
    verificationUri: z.string().url(),
    verificationUriComplete: z.string().url(),
    expiresIn: z.number().positive(),
    interval: z.number().nonnegative(),
  })
  .loose();

const TokenSchema = z
  .object({
    token: z.string().startsWith('ens_'),
    scopes: z.array(z.string()),
    account: z.object({ email: z.string(), name: z.string() }).loose(),
  })
  .loose();

/** Mock mode only: how the fake sign-in ends (`/sign-in?mock=denied`). */
export type MockOutcome = 'approved' | 'denied' | 'expired';
let mockOutcome: MockOutcome = 'approved';
let mockPolls = 0;
export function setMockOutcome(outcome: MockOutcome) {
  mockOutcome = outcome;
}

export async function startDeviceSignIn(): Promise<DeviceCode> {
  if (config.useMocks) {
    mockPolls = 0;
    return mockDeviceCode;
  }
  return apiFetch('/api/cli/auth/start', {
    method: 'POST',
    body: {
      clientName: phoneName(Device.deviceName, Device.modelName),
      platform: process.env.EXPO_OS,
      version: (Constants.expoConfig?.version ?? '').slice(0, 32) || undefined,
      scopes: ['mobile'],
    },
    schema: StartSchema,
  });
}

/** One poll. Never throws: every answer becomes a `PollResult`. */
export async function pollDeviceSignIn(deviceCode: string, signal?: AbortSignal): Promise<PollResult> {
  if (config.useMocks) {
    mockPolls += 1;
    if (mockPolls < 3) return { type: 'pending' };
    if (mockOutcome === 'denied') return { type: 'denied' };
    if (mockOutcome === 'expired') return { type: 'expired' };
    return { type: 'approved', token: 'ens_mock', account: mockSignedInAccount };
  }
  try {
    const answer = await apiFetch('/api/cli/auth/token', { method: 'POST', body: { deviceCode }, schema: TokenSchema, signal });
    return { type: 'approved', token: answer.token, account: { name: answer.account.name, email: answer.account.email } };
  } catch (error) {
    if (error instanceof ApiError) return classifyPoll(error.status, error.message);
    if (error instanceof ZodError) return { type: 'refused', message: 'The server sent a sign-in this app could not read.' };
    return { type: 'unreachable' };
  }
}

/** Words for a failed start, kept on the start screen. */
export function startErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 429) return 'Too many sign-ins. Wait a minute, then try again.';
  if (error instanceof ApiError) return `The server had a problem (${error.status}). Try again in a moment.`;
  if (error instanceof ZodError) return 'The server sent a response this app could not read.';
  return `Could not reach ${config.apiUrl.replace(/^https?:\/\//, '')}. Check the connection and try again.`;
}

/**
 * Paste a key (the fallback): check it with `GET /api/shell`, then keep it.
 * Returns an error to show, or null when signed in. The key is never logged.
 */
export async function signInWithKey(raw: string): Promise<string | null> {
  const token = raw.trim();
  if (!token.startsWith('ens_')) return 'Keys start with ens_.';
  if (config.useMocks) {
    await useAuth.getState().signIn(token, 'pasted');
    return null;
  }
  useAuth.setState({ token });
  try {
    await apiFetch('/api/shell', { schema: ShellSchema });
    // A new account starts from an empty cache (a 401 sign-out does not clear it).
    queryClient.clear();
    await useAuth.getState().signIn(token, 'pasted');
    return null;
  } catch (error) {
    useAuth.setState({ token: null, status: 'signed-out' });
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return 'That key was not accepted.';
    if (error instanceof ApiError) return `The server had a problem (${error.status}). Try again in a moment.`;
    if (error instanceof ZodError) return 'The server sent a response this app could not read.';
    return `Could not reach ${config.apiUrl.replace(/^https?:\/\//, '')}.`;
  }
}
