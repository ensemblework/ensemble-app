import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockPairing } from '@/mocks/settings';

import { apiFetch } from '../client';
import { config } from '../config';
import { deviceKeys } from './devices';

/**
 * Pair a computer from the phone. Server (ensemblework/ensemble,
 * `apps/hub-api/src/devices/routes.ts`): `POST /api/devices/pair` (no body)
 * → 201 `{ code, expiresAt }`, a 10-minute code the computer enters.
 * Allowed for a browser session or a phone (`mobile`) key; a pasted `full`
 * key gets 403. An unverified email gets 403 `EMAIL_UNVERIFIED`.
 * The paired computer keeps its own key after the phone signs out.
 */

export const PairingCodeSchema = z.object({ code: z.string(), expiresAt: z.string() }).loose();
export type PairingCode = z.infer<typeof PairingCodeSchema>;

export function usePairComputer() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      config.useMocks
        ? Promise.resolve({ ...mockPairing, expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() })
        : apiFetch('/api/devices/pair', { method: 'POST', schema: PairingCodeSchema }),
    // The new computer shows up in the device list once it has entered the code (`device` event).
    onSuccess: () => client.invalidateQueries({ queryKey: deviceKeys.all }),
  });
}

/** The code as the computer takes it: 8 letters and digits, no dash (`/api/remote/pair` checks `^[A-Za-z0-9]{8}$`). */
export function rawPairingCode(code: string): string {
  return code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/** "K7NP-4H2Q": the code in two groups of four, for reading. */
export function formatPairingCode(code: string): string {
  const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

/** "9:41 left" (minutes and seconds), or null once expired. */
export function timeLeft(expiresAt: string, now: number = Date.now()): string | null {
  const ms = new Date(expiresAt).getTime() - now;
  if (!(ms > 0)) return null;
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} left`;
}
