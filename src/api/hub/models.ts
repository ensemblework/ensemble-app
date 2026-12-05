import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { mockModelCatalog, mockSubscriptions } from '@/mocks/assign';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * Who can do the work, with each model's thinking levels, context windows, cost and fast mode:
 * - `GET /api/subscriptions`: the person's AI plans (Claude Code, Codex, Copilot, Cursor…) as each paired
 *   computer found them (`apps/hub-api/src/subscriptions/routes.ts`; `SubscriptionAgent` in shared-types).
 * - `GET /api/models`: Ensemble's included models and the person's API keys (`routes/system.ts`).
 * The web's agent picker reads the same two (`apps/hub-web/components/agent/agent-picker.tsx`).
 * The pure helpers that turn these into picker rows and assign fields are in `models-view.ts`.
 */

export const ModelContextSchema = z.object({ id: z.enum(['default', 'long_context']).catch('default'), label: z.string(), tokens: z.number().optional() }).loose();
export type ModelContext = z.infer<typeof ModelContextSchema>;

export const SubscriptionModelSchema = z
  .object({
    id: z.string(),
    label: z.string(),
    aliases: z.array(z.string()).optional(),
    isDefault: z.boolean().optional(),
    efforts: z.array(z.string()).optional(),
    defaultEffort: z.string().optional(),
    contexts: z.array(ModelContextSchema).optional(),
    cost: z.string().optional(),
    /** Set when the model has a fast mode ("on", or Codex's service tier). */
    fast: z.string().optional(),
    description: z.string().optional(),
  })
  .loose();
export type SubscriptionModel = z.infer<typeof SubscriptionModelSchema>;

export const SubscriptionAgentSchema = z
  .object({
    id: z.string(),
    signedIn: z.boolean().nullable().optional(),
    plan: z.string().nullable().optional(),
    account: z.string().nullable().optional(),
    models: z.array(z.unknown()).catch([]),
    typedModels: z.boolean().optional(),
    efforts: z.array(z.string()).optional(),
    problem: z.string().nullable().optional(),
  })
  .loose();

export type SubscriptionAgent = {
  id: string;
  signedIn?: boolean | null;
  plan?: string | null;
  account?: string | null;
  models: SubscriptionModel[];
  typedModels?: boolean;
  efforts?: string[];
  problem?: string | null;
};

/** A computer's `agents` list (from `/api/subscriptions` or the device's capabilities); rows that do not parse are left out. */
export function parseAgents(value: unknown): SubscriptionAgent[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    const agent = SubscriptionAgentSchema.safeParse(row);
    if (!agent.success) return [];
    const models = agent.data.models.flatMap((model) => {
      const parsed = SubscriptionModelSchema.safeParse(model);
      return parsed.success ? [parsed.data] : [];
    });
    const { id, signedIn, plan, account, typedModels, efforts, problem } = agent.data;
    return [{ id, signedIn, plan, account, typedModels, efforts, problem, models }];
  });
}

const ComputerSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    platform: z.string().nullable().optional(),
    local: z.boolean().optional(),
    online: z.boolean(),
    agents: z.unknown(),
  })
  .loose();

export type SubscriptionComputer = { id: string; name: string; platform: string | null; local: boolean; online: boolean; agents: SubscriptionAgent[] };

const SubscriptionsSchema = z.object({ computers: z.array(ComputerSchema).catch([]) }).loose();

export const ModelCatalogSchema = z
  .object({
    providers: z
      .array(
        z
          .object({
            provider: z.string(),
            available: z.boolean(),
            models: z.array(z.string()).catch([]),
            notes: z.record(z.string(), z.object({ available: z.boolean(), reason: z.string().nullable() }).loose()).optional(),
            meta: z.record(z.string(), z.object({ efforts: z.array(z.string()).optional() }).loose()).optional(),
            source: z.string().optional(),
            chat: z.boolean().optional(),
            cheapest: z.string().nullable().optional(),
          })
          .loose(),
      )
      .catch([]),
  })
  .loose();
export type ModelCatalog = z.infer<typeof ModelCatalogSchema>;

export const modelKeys = {
  all: ['models'] as const,
  subscriptions: () => [...modelKeys.all, 'subscriptions'] as const,
  catalog: () => [...modelKeys.all, 'catalog'] as const,
};

/** The person's AI plans on each paired computer, with their models. */
export function useSubscriptions(enabled = true) {
  return useQuery({
    queryKey: modelKeys.subscriptions(),
    enabled,
    staleTime: 30_000,
    queryFn: async ({ signal }): Promise<SubscriptionComputer[]> => {
      const data = config.useMocks ? SubscriptionsSchema.parse(mockSubscriptions) : await apiFetch('/api/subscriptions', { schema: SubscriptionsSchema, signal });
      return data.computers.map((row) => ({ id: row.id, name: row.name, platform: row.platform ?? null, local: row.local === true, online: row.online, agents: parseAgents(row.agents) }));
    },
  });
}

/** Ensemble's included models and the person's API keys (Assign only; New thread runs coding agents). */
export function useModelCatalog(enabled = true) {
  return useQuery({
    queryKey: modelKeys.catalog(),
    enabled,
    staleTime: 5 * 60_000,
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(ModelCatalogSchema.parse(mockModelCatalog)) : apiFetch('/api/models', { schema: ModelCatalogSchema, signal })),
  });
}
