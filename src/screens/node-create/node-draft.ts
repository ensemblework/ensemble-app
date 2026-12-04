import type { NodeTemplate } from '@/api/node/nodes';
import { handleForName, uniqueName } from '@/api/node/nodes-handle';
import { blankLook, pickerLook } from '@/api/node/nodes-look';
import type { NodeAppearance } from '@/components/node-face-model';

import type { ModelPick } from './models';

/**
 * The node being made across the three Create steps (templates, name and
 * look, instructions). Kept in memory only, so it survives moving between
 * the steps and a failed Create node, and is cleared when the node is made.
 */

export type NodeField = 'name' | 'slug' | 'role' | 'charter' | 'look';

export type NodeDraft = {
  templateId: string | null;
  name: string;
  slug: string;
  role: string;
  charter: string;
  look: NodeAppearance;
  model: ModelPick;
  /** Fields the person changed: they follow nothing else after that (the handle stops following the name). */
  edited: readonly NodeField[];
};

const norm = (value: string) => value.trim().toLowerCase();

/**
 * A new draft from a template (its name, made unique; handle; role; look;
 * instructions) or from scratch (empty fields, a look that differs from the
 * person's other nodes).
 */
export function startDraft(template: NodeTemplate | null, existing: { names: readonly string[]; handles: readonly string[] }): NodeDraft {
  const name = template ? uniqueName(template.name, new Set(existing.names.map(norm))) : '';
  return {
    templateId: template?.id ?? null,
    name,
    slug: handleForName(name, template, new Set(existing.handles)),
    role: template?.role ?? '',
    charter: template?.charter ?? '',
    look: template ? pickerLook(template.avatar) : blankLook(existing.names.length),
    model: { provider: null, model: null },
    edited: [],
  };
}

/**
 * Pick a template (or scratch, `null`) for the draft: fields the person
 * already changed stay as they are; the rest come from the template.
 */
export function pickTemplate(draft: NodeDraft | null, template: NodeTemplate | null, existing: { names: readonly string[]; handles: readonly string[] }): NodeDraft {
  const fresh = startDraft(template, existing);
  if (!draft) return fresh;
  const kept = (field: NodeField) => draft.edited.includes(field);
  const name = kept('name') ? draft.name : fresh.name;
  return {
    ...fresh,
    name,
    slug: kept('slug') ? draft.slug : handleForName(name, template, new Set(existing.handles)),
    role: kept('role') ? draft.role : fresh.role,
    charter: kept('charter') ? draft.charter : fresh.charter,
    look: kept('look') ? draft.look : fresh.look,
    model: draft.model,
    edited: draft.edited,
  };
}

/** The name changed: the handle follows it until the person edits the handle. */
export function renameDraft(draft: NodeDraft, name: string, template: NodeTemplate | null, handles: readonly string[]): NodeDraft {
  const edited = draft.edited.includes('name') ? draft.edited : [...draft.edited, 'name' as const];
  if (draft.edited.includes('slug')) return { ...draft, name, edited };
  return { ...draft, name, slug: handleForName(name, template, new Set(handles)), edited };
}
