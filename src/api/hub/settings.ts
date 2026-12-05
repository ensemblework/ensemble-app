import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockSettings } from '@/mocks/settings';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * Account settings (shared with the web app's Settings).
 * Server (ensemblework/ensemble, `apps/hub-api/src/routes/settings.ts`,
 * `Settings` in `packages/shared-types/src/assistant.ts`):
 * `GET /api/settings` → `{ settings, connectors }`;
 * `PATCH /api/settings` with a partial `Settings` (deep-merged on the server)
 * → `{ settings }`, and a `settings.changed` event.
 *
 * Phone-only settings (Show terminal in threads) are in
 * `src/stores/phone-settings.ts`, not here.
 */

export const SettingsSchema = z
  .object({
    appearance: z.object({ theme: z.enum(['dark', 'light', 'system']).catch('system') }).loose(),
    quietHours: z.object({ enabled: z.boolean(), from: z.string(), until: z.string() }).loose(),
    assistant: z.object({ model: z.string().nullable().optional(), reasoningEffort: z.string().nullable().optional() }).loose(),
    orchestration: z.object({ runWithoutAsking: z.boolean().catch(false) }).loose(),
  })
  .loose();
export type Settings = z.infer<typeof SettingsSchema>;

const ConnectorSchema = z.object({ id: z.string(), label: z.string(), configured: z.boolean() }).loose();
export type Connector = z.infer<typeof ConnectorSchema>;

const SettingsResponseSchema = z.object({ settings: SettingsSchema, connectors: z.array(ConnectorSchema).catch([]) }).loose();
export type SettingsResponse = z.infer<typeof SettingsResponseSchema>;

/** Only what the phone changes. The server deep-merges it into the saved settings. */
export type SettingsPatch = {
  appearance?: { theme: Settings['appearance']['theme'] };
  quietHours?: { enabled: boolean };
  orchestration?: { runWithoutAsking: boolean };
};

export const settingsKeys = { all: ['settings'] as const };

export function useAccountSettings() {
  return useQuery({
    queryKey: settingsKeys.all,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockSettings) : apiFetch('/api/settings', { schema: SettingsResponseSchema, signal })),
  });
}

/** Merge a patch into the cached settings, as the server does. */
export function mergeSettings(current: Settings, patch: SettingsPatch): Settings {
  return {
    ...current,
    appearance: { ...current.appearance, ...patch.appearance },
    quietHours: { ...current.quietHours, ...patch.quietHours },
    orchestration: { ...current.orchestration, ...patch.orchestration },
  };
}

export function useUpdateSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: SettingsPatch) =>
      config.useMocks
        ? Promise.resolve(void Object.assign(mockSettings, { settings: mergeSettings(mockSettings.settings, patch) }))
        : apiFetch('/api/settings', { method: 'PATCH', body: patch }),
    // Simple switches: show the change at once, put it back if the save fails.
    onMutate: async (patch) => {
      await client.cancelQueries({ queryKey: settingsKeys.all });
      const before = client.getQueryData<SettingsResponse>(settingsKeys.all);
      if (before) client.setQueryData<SettingsResponse>(settingsKeys.all, { ...before, settings: mergeSettings(before.settings, patch) });
      return { before };
    },
    onError: (_error, _patch, context) => {
      if (context?.before) client.setQueryData(settingsKeys.all, context.before);
    },
    onSettled: () => client.invalidateQueries({ queryKey: settingsKeys.all }),
  });
}

/** "Quiet 23:00–07:00" or "Off". */
export function quietHoursLabel(quiet: Settings['quietHours']): string {
  return quiet.enabled ? `Quiet ${quiet.from}–${quiet.until}` : 'Off';
}

/** "GitHub, Google": the connected apps, or "None". */
export function connectionsLabel(connectors: Connector[]): string {
  const on = connectors.filter((c) => c.configured).map((c) => c.label);
  if (on.length === 0) return 'None';
  return on.length > 2 ? `${on.slice(0, 2).join(', ')} +${on.length - 2}` : on.join(', ');
}

export const THEME_LABEL: Record<Settings['appearance']['theme'], string> = { dark: 'Dark', light: 'Light', system: 'System' };

/** "Auto", "gpt-6.1-sol · Medium effort": the assistant's model (its id as saved) and its thinking effort, as Settings shows it. */
export function assistantModelLabel(assistant: Settings['assistant']): string {
  const model = assistant.model?.trim();
  const name = !model || model === 'auto' ? 'Auto' : model;
  const effort = assistant.reasoningEffort?.trim();
  return effort ? `${name} · ${effort[0].toUpperCase()}${effort.slice(1)} effort` : name;
}
