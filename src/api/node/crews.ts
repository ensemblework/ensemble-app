import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { z } from 'zod';

import { useAuth } from '@/auth/auth-store';

import { apiFetch } from '../client';
import { config } from '../config';
import { nodeKeys, type Bootstrap } from './bootstrap';
import { nodeCreateKeys, refreshDirectory, RoomSchema, type GroupMode, type NodeRoomInfo } from './nodes';
import { mockNodeStore } from './nodes-mock';

/**
 * Crews: make one, rename it, pick how it answers and who leads, add and
 * remove nodes, export it as Markdown, delete it.
 * Server: `apps/hub-api/src/node/routes.ts` (`/api/node/crews`,
 * `/api/node/rooms/:id`, `/api/node/rooms/:id/nodes`,
 * `/api/node/rooms/:id/members/:memberId`, `/api/node/rooms/:id/export`).
 * Only the person who made a crew may change it; the server says so (403).
 */

const RoomReplySchema = z.object({ room: RoomSchema }).loose();

/** Put a changed crew into the cached bootstrap at once, so the screen shows it before the refetch. */
function patchCachedRoom(client: QueryClient, room: NodeRoomInfo) {
  client.setQueryData<Bootstrap>(nodeKeys.bootstrap(), (old) =>
    old ? { ...old, rooms: old.rooms.map((row) => (row.id === room.id ? { ...row, ...room, kind: row.kind } : row)) } : old,
  );
}

function useRoomMutation<T>(run: (input: T) => Promise<NodeRoomInfo | void>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (room) => {
      if (room && !config.useMocks) patchCachedRoom(client, room);
    },
    onSettled: () => refreshDirectory(client),
  });
}

export type NewCrewInput = { title: string; nodeIds: string[]; leadNodeId?: string };

/** Makes a crew of nodes the person already has. Resolves to the new crew. */
export function useCreateCrew() {
  return useRoomMutation(async (input: NewCrewInput) => {
    if (config.useMocks) return mockNodeStore.createCrew(input);
    return (await apiFetch('/api/node/crews', { method: 'POST', body: input, schema: RoomReplySchema })).room;
  });
}

export type CrewChanges = { title?: string; mode?: GroupMode; leadNodeIds?: string[] };

export function useUpdateCrew() {
  return useRoomMutation(async ({ roomId, changes }: { roomId: string; changes: CrewChanges }) => {
    if (config.useMocks) return mockNodeStore.updateCrew(roomId, changes);
    return (await apiFetch(`/api/node/rooms/${roomId}`, { method: 'PATCH', body: changes, schema: RoomReplySchema })).room;
  });
}

/** Adds one of the person's nodes to the crew. */
export function useAddCrewNode() {
  return useRoomMutation(async ({ roomId, nodeId }: { roomId: string; nodeId: string }) => {
    if (config.useMocks) return mockNodeStore.addCrewNode(roomId, nodeId);
    return (await apiFetch(`/api/node/rooms/${roomId}/nodes`, { method: 'POST', body: { nodeId }, schema: RoomReplySchema })).room;
  });
}

/** Removes a member (by its member id, not the node id). The server picks a new lead when the lead leaves. */
export function useRemoveCrewMember() {
  return useRoomMutation(async ({ roomId, memberId }: { roomId: string; memberId: string }) => {
    if (config.useMocks) return mockNodeStore.removeCrewMember(roomId, memberId);
    await apiFetch(`/api/node/rooms/${roomId}/members/${memberId}`, { method: 'DELETE' });
  });
}

/** Makes a member the crew's lead. */
export function useMakeCrewLead() {
  return useRoomMutation(async ({ roomId, memberId }: { roomId: string; memberId: string }) => {
    if (config.useMocks) return mockNodeStore.makeCrewLead(roomId, memberId);
    return (await apiFetch(`/api/node/rooms/${roomId}/members/${memberId}`, { method: 'PATCH', body: { lead: true }, schema: RoomReplySchema })).room;
  });
}

/** Deletes the crew for everyone in it. Its nodes stay. */
export function useDeleteCrew() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (roomId: string) => {
      if (config.useMocks) return mockNodeStore.deleteCrew(roomId);
      await apiFetch(`/api/node/rooms/${roomId}`, { method: 'DELETE' });
    },
    onSettled: () => Promise.all([refreshDirectory(client), client.invalidateQueries({ queryKey: nodeCreateKeys.routines() })]),
  });
}

/** The file name the server gives an export (`routes.ts`), so the share sheet shows the same name. */
export function exportFileName(title: string | null): string {
  const base = (title ?? '').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `${base || 'room'}.md`;
}

/**
 * Export as Markdown: the server writes the crew's messages as a Markdown
 * file; the phone saves it in its cache and opens the share sheet (Save to
 * Files, Mail, …). Never opened inside the app.
 */
export function useExportCrew() {
  return useMutation({
    mutationFn: async ({ roomId, title }: { roomId: string; title: string | null }) => {
      if (process.env.EXPO_OS === 'web') throw new Error('Export works in the app on your phone.');
      if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
      const file = new File(Paths.cache, exportFileName(title));
      if (config.useMocks) {
        await file.write(mockNodeStore.exportMarkdown(roomId));
      } else {
        const token = useAuth.getState().token;
        try {
          await File.downloadFileAsync(`${config.apiUrl}/api/node/rooms/${roomId}/export`, file, {
            headers: token ? { Authorization: `Bearer ${token}`, Accept: 'text/markdown' } : { Accept: 'text/markdown' },
            idempotent: true,
          });
        } catch {
          throw new Error("Couldn't export this crew. Check the connection and try again.");
        }
      }
      await Sharing.shareAsync(file.uri, { mimeType: 'text/markdown', UTI: 'net.daringfireball.markdown', dialogTitle: 'Export as Markdown' });
    },
  });
}
