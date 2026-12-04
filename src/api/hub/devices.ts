import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * Paired computers: the Agents computer picker, and the sign-out sheet's list.
 * Server: `GET /api/devices` (`deviceJson` in `apps/hub-api/src/devices/routes.ts`).
 * Phone (`mobile`) keys may call it since ensemblework/ensemble#489; a pasted
 * `full` key gets 401/403, which the screens show as "sign in with the phone flow".
 *
 * Owned by the Agents area (docs/WORK_SPLIT.md). More + Settings imports it.
 */
export const DeviceSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    platform: z.string().nullable().optional(),
    online: z.boolean(),
    lastSeenAt: z.string().nullable(),
    createdAt: z.string(),
    folders: z.array(z.string()).optional(),
  })
  .loose();
export type Device = z.infer<typeof DeviceSchema>;

const DeviceListSchema = z.object({ devices: z.array(DeviceSchema) }).loose();

export const deviceKeys = {
  all: ['devices'] as const,
  list: () => [...deviceKeys.all, 'list'] as const,
};

/** Mock computers, as drawn in the Agents header and the sign-out sheet. */
export const mockDevices: Device[] = [
  { id: 'dev-home', name: "Akash's-HomeServer", platform: 'linux', online: true, lastSeenAt: '2026-12-04T09:40:00.000Z', createdAt: '2026-10-01T10:00:00.000Z', folders: ['~/code/ensemble'] },
  { id: 'dev-mac', name: "Akash's MacBook", platform: 'darwin', online: false, lastSeenAt: '2026-12-02T18:10:00.000Z', createdAt: '2026-11-12T10:00:00.000Z', folders: [] },
];

export function useDevices() {
  return useQuery({
    queryKey: deviceKeys.list(),
    queryFn: ({ signal }) =>
      config.useMocks ? Promise.resolve(mockDevices) : apiFetch('/api/devices', { schema: DeviceListSchema, signal }).then((r) => r.devices),
  });
}
