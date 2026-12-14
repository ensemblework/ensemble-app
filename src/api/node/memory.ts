import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { mockNodeStore } from './nodes-mock';

/**
 * What a node remembers, in its settings (as the web's `node-memory.tsx`):
 * its own memories and the ones about the person that all their nodes read.
 * Add one, change its words (a new revision replaces it), pin or unpin,
 * archive or restore, or delete it with its earlier revisions.
 * Server: `apps/hub-api/src/node/routes.ts` (`/api/node/nodes/:id/memory`).
 * A server without memory scopes sends the words only: those can be deleted,
 * not edited, pinned or archived (`memoryEditable`).
 */

/** The most characters one memory holds (the hub's `MEMORY_CHARS` in `apps/hub-api/src/node/memory.ts`). */
export const MEMORY_CHARS = 2000;

export const MemorySchema = z
  .object({
    id: z.string(),
    content: z.string(),
    createdAt: z.string().nullish(),
    key: z.string().nullish(),
    scope: z.string().nullish(),
    scopeTitle: z.string().nullish(),
    ownerWide: z.boolean().optional(),
    pinned: z.boolean().optional(),
    archived: z.boolean().optional(),
    supersededById: z.string().nullish(),
  })
  .loose();
export type NodeMemory = z.infer<typeof MemorySchema>;

const MemoriesSchema = z.object({ memories: z.array(MemorySchema) }).loose();

export const memoryKeys = { node: (nodeId: string) => ['node-memory', nodeId] as const };

/** A node's memories: live ones first (pinned, then newest), then archived ones, in the server's order. */
export function useNodeMemories(nodeId: string) {
  return useQuery({
    queryKey: memoryKeys.node(nodeId),
    enabled: Boolean(nodeId),
    queryFn: async ({ signal }) =>
      config.useMocks ? mockNodeStore.memories(nodeId) : (await apiFetch(`/api/node/nodes/${nodeId}/memory`, { schema: MemoriesSchema, signal })).memories,
  });
}

export type MemoryChange = { content?: string; pinned?: boolean; archived?: boolean } | 'delete';

/** Add a memory (`POST`). */
export function useAddMemory(nodeId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (content: string) => {
      if (config.useMocks) return mockNodeStore.addMemory(nodeId, content);
      await apiFetch(`/api/node/nodes/${nodeId}/memory`, { method: 'POST', body: { content } });
    },
    onSettled: () => client.invalidateQueries({ queryKey: memoryKeys.node(nodeId) }),
  });
}

/** Change one memory (`PATCH`: new words, a pin, an archive) or delete it (`DELETE`). The list is read again after. */
export function useChangeMemory(nodeId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ memoryId, change }: { memoryId: string; change: MemoryChange }) => {
      if (config.useMocks) return mockNodeStore.changeMemory(nodeId, memoryId, change);
      const path = `/api/node/nodes/${nodeId}/memory/${memoryId}`;
      if (change === 'delete') await apiFetch(path, { method: 'DELETE' });
      else await apiFetch(path, { method: 'PATCH', body: change });
    },
    onSettled: () => client.invalidateQueries({ queryKey: memoryKeys.node(nodeId) }),
  });
}

// ── pure: what the list shows ────────────────────────────────────────────────

/** The memories shown now (no newer revision replaced them): live ones, and archived ones apart. */
export function memoryGroups(memories: readonly NodeMemory[]): { live: NodeMemory[]; archived: NodeMemory[] } {
  const current = memories.filter((row) => !row.supersededById);
  return { live: current.filter((row) => !row.archived), archived: current.filter((row) => row.archived) };
}

/** Whether this server keeps memory scopes, so a memory can be edited, pinned and archived. */
export const memoryEditable = (memory: NodeMemory): boolean => typeof memory.pinned === 'boolean' && typeof memory.archived === 'boolean';

/** The small words under a memory, in the web's words: pinned, where it applies, its key, archived. */
export function memoryMarkers(memory: NodeMemory): string[] {
  const markers: string[] = [];
  const title = memory.scopeTitle?.trim();
  if (memory.pinned) markers.push('Pinned');
  if (memory.ownerWide || memory.scope === 'owner') markers.push('All your nodes');
  else if (memory.scope === 'room') markers.push(title ? `In “${title}”` : 'One conversation');
  else if (memory.scope === 'project') markers.push(title ? `Project “${title}”` : 'One project');
  if (memory.key?.trim()) markers.push(`Key: ${memory.key.trim()}`);
  if (memory.archived) markers.push('Archived');
  return markers;
}
