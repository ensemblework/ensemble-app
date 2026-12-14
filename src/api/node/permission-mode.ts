import { useUpdateNode, type NodeInfo } from './nodes';

/**
 * A node's agent permission mode, the three modes of Ensemble Node's settings
 * (ensemblework/ensemble-node#101, `apps/node-web/lib/agent-permission.ts`):
 * - Ask permissions (`ask`): commands and edits wait for approval. Reading goes ahead.
 * - Review only (`review`): tool calls go ahead; only a decision waits. The default.
 * - Run unattended (`unattended`): it takes the recommended path and finishes.
 *
 * The hub keeps it on the node as `autonomy.permissionMode` (ensemblework/ensemble#616)
 * and refuses any other value, so every surface reads the same choice from the
 * node and saves it with `PATCH /api/node/nodes/:id`.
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

/** The mode a node runs in: what the hub stored, else Review only (a node that never chose). */
export function nodePermissionMode(node: Pick<NodeInfo, 'autonomy'> | null | undefined): PermissionMode {
  const stored = node?.autonomy?.permissionMode;
  return isPermissionMode(stored) ? stored : DEFAULT_PERMISSION_MODE;
}

/** Change a node's mode. It shows at once and goes back if the hub refuses; the error comes back through the mutation. */
export function useSetPermissionMode() {
  const update = useUpdateNode({ optimistic: true });
  const set = (node: Pick<NodeInfo, 'id'>, mode: PermissionMode) => update.mutate({ id: node.id, changes: { autonomy: { permissionMode: mode } } });
  return { set, isPending: update.isPending, error: update.error };
}
