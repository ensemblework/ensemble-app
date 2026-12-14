import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { config } from '../config';
import { useUpdateNode, type NodeInfo } from './nodes';

/**
 * A node's agent permission mode, the three modes of Ensemble Node's settings
 * (ensemblework/ensemble-node#101, `apps/node-web/lib/agent-permission.ts`):
 * - Ask permissions (`ask`): commands and edits wait for approval. Reading goes ahead.
 * - Review only (`review`): tool calls go ahead; only a decision waits. The default.
 * - Run unattended (`unattended`): it takes the recommended path and finishes.
 *
 * The choice is sent as `autonomy.permissionMode` (`PATCH /api/node/nodes/:id`)
 * and read from the node first, so every surface agrees once the hub keeps it.
 * Until then the hub drops the key, so the phone keeps its own copy, as the web
 * keeps one in the browser (SYSTEM_DESIGN.md §13, S24).
 */

export type PermissionMode = 'ask' | 'review' | 'unattended';

/** The three choices, in the web's order and words. Review only is the default. */
export const PERMISSION_MODES: readonly { id: PermissionMode; title: string; hint: string }[] = [
  { id: 'ask', title: 'Ask permissions', hint: 'Every significant permission, such as running code, waits for your approval. Reading goes ahead.' },
  { id: 'review', title: 'Review only', hint: 'Tool calls go ahead. Only a decision, such as path A or path B, waits for you.' },
  { id: 'unattended', title: 'Run unattended', hint: 'It takes the recommended path and finishes. It waits only when it is truly blocked.' },
];

export const DEFAULT_PERMISSION_MODE: PermissionMode = 'review';

export function isPermissionMode(value: unknown): value is PermissionMode {
  return value === 'ask' || value === 'review' || value === 'unattended';
}

export function permissionModeTitle(mode: PermissionMode): string {
  return PERMISSION_MODES.find((row) => row.id === mode)!.title;
}

type ModeSource = { id: string; permissionMode?: unknown; autonomy?: { permissionMode?: unknown } | null } | null | undefined;

/** The mode a node runs in: what the hub stored wins, then this phone's copy, else Review only. */
export function nodePermissionMode(node: ModeSource, stored?: string | null): PermissionMode {
  if (isPermissionMode(node?.permissionMode)) return node.permissionMode;
  if (isPermissionMode(node?.autonomy?.permissionMode)) return node.autonomy.permissionMode;
  return isPermissionMode(stored) ? stored : DEFAULT_PERMISSION_MODE;
}

type StoredModes = {
  modes: Record<string, PermissionMode>;
  remember: (nodeId: string, mode: PermissionMode) => void;
};

/** This phone's copy of each node's choice, until the hub keeps it. */
export const usePermissionModes = create<StoredModes>()(
  persist(
    (set) => ({
      modes: {},
      remember: (nodeId, mode) => set((state) => ({ modes: { ...state.modes, [nodeId]: mode } })),
    }),
    {
      name: config.useMocks ? 'ensemble.node.permission-mode.mock' : 'ensemble.node.permission-mode',
      storage: createJSONStorage(() => Storage),
      version: 1,
    },
  ),
);

/** The mode this node runs in, for its settings and the chat's model chip. */
export function useNodePermissionMode(node: ModeSource): PermissionMode {
  const stored = usePermissionModes((state) => (node ? state.modes[node.id] : undefined));
  return nodePermissionMode(node, stored);
}

/** Change a node's mode: kept on this phone at once, and sent to the hub. A refusal comes back through the mutation. */
export function useSetPermissionMode() {
  const update = useUpdateNode({ optimistic: true });
  const remember = usePermissionModes((state) => state.remember);
  const set = (node: Pick<NodeInfo, 'id'>, mode: PermissionMode) => {
    remember(node.id, mode);
    update.mutate({ id: node.id, changes: { autonomy: { permissionMode: mode } } });
  };
  return { set, isPending: update.isPending, error: update.error };
}
