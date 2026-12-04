import type { NodeChanges, NodeInfo } from '@/api/node/nodes';
import { pickerLook, sameLook, serverLook } from '@/api/node/nodes-look';
import type { NodeAppearance } from '@/components/node-face-model';
import type { ModelPick } from '@/screens/node-create/models';

/** Edit node: the form's values, and what to send when it is saved. */

export type NodeForm = { name: string; slug: string; role: string; charter: string; look: NodeAppearance; model: ModelPick };

export function formOf(node: NodeInfo): NodeForm {
  return {
    name: node.name,
    slug: node.slug,
    role: node.role ?? '',
    charter: node.charter ?? '',
    look: pickerLook(node.avatar),
    model: { provider: node.provider ?? null, model: node.model ?? null },
  };
}

/** Only what changed is sent; an untouched look is not rewritten in the server's names. */
export function nodeChanges(node: NodeInfo, form: NodeForm): NodeChanges {
  const before = formOf(node);
  const changes: NodeChanges = {};
  if (form.name.trim() !== before.name) changes.name = form.name.trim();
  if (form.slug !== before.slug) changes.slug = form.slug;
  if (form.role.trim() !== before.role) changes.role = form.role.trim();
  if (form.charter !== before.charter) changes.charter = form.charter;
  if (!sameLook(form.look, before.look)) changes.avatar = serverLook(form.look);
  if (form.model.model !== before.model.model || (form.model.model && form.model.provider !== before.model.provider)) {
    changes.model = form.model.model;
    changes.provider = form.model.provider;
  }
  return changes;
}
