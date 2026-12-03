import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { mockBootstrap } from '@/mocks/node';

/**
 * Ensemble Node start-up data: me, nodes, rooms (direct chats and crews),
 * templates, models and limits, in one call.
 * Server: `GET /api/node/bootstrap` in `apps/hub-api/src/node/routes.ts`.
 * Web mirror of the response types: `apps/node-web/lib/types.ts` in
 * ensemblework/ensemble-node. Copy the fields you need from there.
 */

export const NodeRoomSchema = z
  .object({
    id: z.string(),
    kind: z.enum(['dm', 'crew', 'room', 'task']),
    title: z.string().nullable(),
  })
  .loose();

export const NodeAgentSchema = z
  .object({
    id: z.string(),
    slug: z.string(),
    name: z.string(),
    role: z.string().nullable().optional(),
    avatar: z.unknown(),
  })
  .loose();

export const BootstrapSchema = z
  .object({
    nodes: z.array(NodeAgentSchema),
    rooms: z.array(NodeRoomSchema),
  })
  .loose();
export type Bootstrap = z.infer<typeof BootstrapSchema>;

export const nodeKeys = {
  all: ['node'] as const,
  bootstrap: () => [...nodeKeys.all, 'bootstrap'] as const,
  messages: (roomId: string) => [...nodeKeys.all, 'messages', roomId] as const,
};

export function useNodeBootstrap() {
  return useQuery({
    queryKey: nodeKeys.bootstrap(),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockBootstrap) : apiFetch('/api/node/bootstrap', { schema: BootstrapSchema, signal })),
  });
}
