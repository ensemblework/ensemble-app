import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { mockDevices } from '@/mocks/agents';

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
    /** What Ensemble on the computer reported: its agents and their models, the engines it runs, Code switches. */
    capabilities: z.unknown().optional(),
  })
  .loose();
export type Device = z.infer<typeof DeviceSchema>;

const DeviceListSchema = z.object({ devices: z.array(DeviceSchema) }).loose();

export const deviceKeys = {
  all: ['devices'] as const,
  list: () => [...deviceKeys.all, 'list'] as const,
};

/** Mock computers, as drawn in the Agents header and the sign-out sheet. */
export { mockDevices };

export function useDevices() {
  return useQuery({
    queryKey: deviceKeys.list(),
    queryFn: ({ signal }) =>
      config.useMocks ? Promise.resolve(mockDevices) : apiFetch('/api/devices', { schema: DeviceListSchema, signal }).then((r) => r.devices),
  });
}

const ModelSchema = z.object({ id: z.string(), label: z.string().optional(), isDefault: z.boolean().optional() }).loose();
const AgentSchema = z.object({ id: z.string(), signedIn: z.boolean().nullable().optional(), models: z.array(ModelSchema).default([]) }).loose();
const CapabilitiesSchema = z
  .object({
    agents: z.array(z.unknown()).optional(),
    engines: z.array(z.string()).optional(),
    code: z.unknown().optional(),
    webTerminal: z.boolean().optional(),
  })
  .loose();

export type DeviceModel = { id: string; label: string; isDefault: boolean };
export type DeviceAgent = { id: string; signedIn: boolean | null; models: DeviceModel[] };

/**
 * The coding agents a computer offers for a new thread, with their models
 * (`capabilities.agents`, as the web's `computerAgent` reads them). An agent
 * the computer does not run (`capabilities.engines`) is left out. Agents that
 * did not report a list come back with no models (the agent's default).
 */
export function deviceAgents(device: Pick<Device, 'capabilities'> | null | undefined): DeviceAgent[] {
  const caps = CapabilitiesSchema.safeParse(device?.capabilities ?? {});
  if (!caps.success) return [];
  const engines = caps.data.engines;
  const agents: DeviceAgent[] = [];
  for (const raw of caps.data.agents ?? []) {
    const agent = AgentSchema.safeParse(raw);
    if (!agent.success) continue;
    if (engines && !engines.includes(agent.data.id)) continue;
    agents.push({
      id: agent.data.id,
      signedIn: agent.data.signedIn ?? null,
      models: agent.data.models.map((model) => ({ id: model.id, label: model.label ?? model.id, isDefault: model.isDefault === true })),
    });
  }
  if (agents.length === 0 && engines) return engines.filter((id) => id !== 'ensemble').map((id) => ({ id, signedIn: null, models: [] }));
  return agents;
}

/** Whether the computer lets the phone open its terminal (`ensemble web terminal on`). Unknown counts as allowed: the server says why not. */
export function deviceAllowsTerminal(device: Pick<Device, 'capabilities'> | null | undefined): boolean {
  const caps = CapabilitiesSchema.safeParse(device?.capabilities ?? {});
  return !caps.success || caps.data.webTerminal !== false;
}
