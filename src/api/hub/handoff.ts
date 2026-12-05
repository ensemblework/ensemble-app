import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockRunProfileSettings } from '@/mocks/page-editor';

import { apiFetch } from '../client';
import { config } from '../config';
import type { Device } from './devices';
import { taskKeys } from './pages-task';

/**
 * "Hand off to an agent" on a task's page: the web's Quick assign (`apps/hub-web/lib/quick-assign.ts`)
 * with the person's default run profile (Settings → Run profiles; the built-in Quick profile when
 * none is saved), sent to `POST /api/agent/assign` as the web sends it.
 *
 * Where it runs: the profile's computer, else the paired computer the person picks (an online
 * one first). Without a computer the server tries its own runner, which only the hosted
 * operator may use ("Host workspace execution is available only to the hosted Ensemble
 * operator"), so the phone always names a paired computer when there is one. The agent is the
 * profile's, or one the person picks from the computer's agents.
 * Server: `apps/hub-api/src/routes/agents.ts`, `workspace/assign.ts` (`Assign`, `createDeviceJob`).
 */

const RunPlaceSchema = z.object({ kind: z.string(), label: z.string().optional(), path: z.string().optional() }).loose();

const RunProfileSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    deviceId: z.string().nullable().default(null),
    place: RunPlaceSchema.optional(),
    engine: z.string().default('ensemble'),
    model: z.string().default(''),
    effort: z.string().default('default'),
    context: z.string().optional(),
    fast: z.boolean().optional(),
    branchMode: z.string().default('as-is'),
    delivery: z.string().default('push'),
    askBeforePublish: z.boolean().default(false),
    mode: z.string().default('review'),
    sandbox: z.boolean().default(false),
    useCredentials: z.boolean().default(false),
    network: z.boolean().default(true),
    markDone: z.boolean().default(true),
    maxMinutes: z.number().nullable().default(null),
    maxToolCalls: z.number().nullable().default(null),
    maxTurns: z.number().nullable().default(null),
    instructions: z.string().default(''),
    pullRequest: z.object({ base: z.string(), merge: z.string() }).loose().nullable().default(null),
    secrets: z.array(z.string()).optional(),
    toolsOff: z.array(z.string()).optional(),
    team: z.object({ on: z.boolean(), roleIds: z.array(z.string()) }).loose().optional(),
    target: z.string().optional(),
  })
  .loose();
export type RunProfile = z.infer<typeof RunProfileSchema>;

export type RunProfileSettings = {
  runProfiles: RunProfile[];
  defaultRunProfileId: string | null;
  orchestration: { defaultExecution?: string; sandboxNetwork?: boolean };
};

const SettingsSchema = z
  .object({
    settings: z
      .object({
        runProfiles: z.array(z.unknown()).catch([]),
        defaultRunProfileId: z.string().nullable().catch(null),
        orchestration: z.object({ defaultExecution: z.string().optional(), sandboxNetwork: z.boolean().optional() }).loose().catch({}),
      })
      .loose(),
  })
  .loose();

/** Under the Settings key, so a settings change refreshes it too. */
export const handOffKeys = { profiles: ['settings', 'run-profiles'] as const };

export function useRunProfiles() {
  return useQuery({
    queryKey: handOffKeys.profiles,
    queryFn: async ({ signal }): Promise<RunProfileSettings> => {
      if (config.useMocks) return mockRunProfileSettings;
      const { settings } = await apiFetch('/api/settings', { schema: SettingsSchema, signal });
      // A profile the phone cannot read is left out rather than failing the rest.
      const runProfiles = settings.runProfiles.flatMap((row) => {
        const parsed = RunProfileSchema.safeParse(row);
        return parsed.success ? [parsed.data] : [];
      });
      return { runProfiles, defaultRunProfileId: settings.defaultRunProfileId, orchestration: settings.orchestration };
    },
  });
}

/** The built-in profile while none is saved (`quickRunProfile` in shared-types): its own checkout, git without limits, Review only. */
export function quickRunProfile(orchestration: RunProfileSettings['orchestration']): RunProfile {
  return RunProfileSchema.parse({
    id: 'quick',
    name: 'Quick',
    deviceId: null,
    engine: 'ensemble',
    sandbox: orchestration.defaultExecution === 'sandbox',
    network: orchestration.sandboxNetwork ?? true,
  });
}

/** The default profile: the one marked default, else the first saved, else Quick. */
export function defaultRunProfile(settings: RunProfileSettings): RunProfile {
  const list = settings.runProfiles.length ? settings.runProfiles : [quickRunProfile(settings.orchestration)];
  return list.find((row) => row.id === settings.defaultRunProfileId) ?? list[0]!;
}

/**
 * The computer a hand-off goes to before the person picks: the profile's, else (none named, or
 * no longer paired) an online one, else the first.
 */
export function defaultComputer(profile: RunProfile, devices: readonly Device[]): Device | null {
  const own = profile.deviceId ? devices.find((device) => device.id === profile.deviceId) : undefined;
  return own ?? devices.find((device) => device.online) ?? devices[0] ?? null;
}

/**
 * Why the profile cannot run where it is sent (`runPlaceProblem` in shared-types), or null.
 * A profile's saved folder belongs to its own computer.
 */
export function handOffProblem(profile: RunProfile, devices: readonly Device[], computer: Device | null): string | null {
  if (!computer && profile.deviceId && !devices.some((device) => device.id === profile.deviceId)) return "This profile's computer is no longer paired. Pair it again, or pick another profile on the web.";
  if (!computer && profile.engine !== 'ensemble') return 'Pair a computer to run your own coding agent: More → Settings → Pair a computer.';
  const place = profile.place;
  // A saved folder with no computer is on the server's own computer, which the phone cannot hand off to.
  if (place?.kind === 'folder' && !profile.deviceId) return "This profile works in a folder that is not on a paired computer. Choose the folder again on the computer where it runs, or hand off from the web.";
  if (place?.kind !== 'folder' || !computer || computer.id !== profile.deviceId) return null;
  if (!computer.online) return `${computer.name} is offline. Open Ensemble there before handing off.`;
  if (place.label && !(computer.folders ?? []).includes(place.label)) return `${computer.name} no longer shares “${place.label}”. Choose the folder again on the web.`;
  return null;
}

export type HandOffChoice = {
  /** The paired computer, or null when there is none (the server's own runner). */
  computer: Device | null;
  /** Another agent than the profile's, by engine id (`claude-code`, `codex`…), with its default model. */
  engine?: string | null;
};

/** Pick a team only when the profile can lead one (`profileLeadsTeam` on the web). */
const leadsTeam = (profile: RunProfile) => (profile.engine === 'ensemble' && !profile.model.trim()) || (profile.engine !== 'ensemble' && profile.target !== 'cloud');

/** The body of `POST /api/agent/assign`, as the web's `quickAssignInput` builds it, with the person's picks. */
export function handOffInput(taskId: string, profile: RunProfile, choice: HandOffChoice): Record<string, unknown> {
  const engine = choice.engine && choice.engine !== profile.engine ? choice.engine : profile.engine;
  const ownAgent = engine === profile.engine;
  const model = ownAgent ? profile.model.trim() : '';
  const [provider, modelId] = model.includes('::') ? model.split('::', 2) : [undefined, model];
  const agent =
    engine === 'ensemble'
      ? { engine, ...(model ? { ...(provider ? { provider } : {}), model: modelId } : {}), ...(model && profile.effort !== 'default' ? { reasoningEffort: profile.effort } : {}) }
      : {
          engine,
          ...(model ? { model } : {}),
          ...(ownAgent && profile.effort !== 'default' ? { reasoningEffort: profile.effort } : {}),
          ...(ownAgent && profile.context && profile.context !== 'default' ? { contextTier: profile.context } : {}),
          ...(ownAgent && profile.fast ? { fast: true } : {}),
        };
  const computer = choice.computer;
  const ownComputer = Boolean(computer && computer.id === profile.deviceId);
  // The profile's folder only on the profile's own computer: elsewhere the run gets its own checkout.
  const place = profile.place && (!profile.deviceId || ownComputer) ? profile.place : undefined;
  return {
    taskId,
    ...agent,
    instructions: profile.instructions,
    markDone: profile.markDone,
    network: profile.network,
    // As the web: the profile's own choice on its own computer; none on a computer picked for it.
    ...(computer ? { deviceId: computer.id, useCredentials: ownComputer ? profile.useCredentials : false } : { useCredentials: profile.useCredentials }),
    ...(place ? { place } : {}),
    ...(profile.maxMinutes ? { maxMinutes: profile.maxMinutes } : {}),
    ...(profile.maxToolCalls ? { maxToolCalls: profile.maxToolCalls } : {}),
    ...(profile.maxTurns ? { maxTurns: profile.maxTurns } : {}),
    branchMode: profile.branchMode,
    ...(profile.branchMode === 'new' ? { branch: `ensemble/task-${taskId.slice(0, 8)}-${Date.now().toString(36)}` } : {}),
    delivery: profile.delivery,
    askBeforePublish: profile.askBeforePublish,
    mode: profile.mode,
    sandbox: profile.sandbox,
    ...(profile.secrets?.length ? { secrets: profile.secrets } : {}),
    ...(profile.toolsOff?.length ? { toolsOff: profile.toolsOff } : {}),
    ...(profile.team?.on && profile.team.roleIds.length && ownAgent && leadsTeam(profile) ? { team: profile.team } : {}),
    ...(profile.pullRequest ? { pullRequest: { base: profile.pullRequest.base, merge: profile.pullRequest.merge }, delivery: 'commit', network: true } : {}),
  };
}

const HandOffSchema = z.object({ jobId: z.string(), threadId: z.string().optional() }).loose();
export type HandOffResult = z.infer<typeof HandOffSchema>;

export function useHandOff(taskId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>): Promise<HandOffResult> =>
      config.useMocks ? Promise.resolve({ jobId: 'job-mock' }) : apiFetch('/api/agent/assign', { method: 'POST', body, schema: HandOffSchema }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: taskKeys.detail(taskId) });
      void client.invalidateQueries({ queryKey: taskKeys.runs(taskId) });
    },
  });
}
