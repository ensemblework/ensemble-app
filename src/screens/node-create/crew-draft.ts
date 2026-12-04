import type { CrewTemplate, NodeTemplate } from '@/api/node/nodes';
import { handleForName, handleProblem, uniqueName } from '@/api/node/nodes-handle';
import { blankLook, pickerLook } from '@/api/node/nodes-look';
import type { NodeAppearance } from '@/components/node-face-model';

/**
 * Create crew: the new nodes it will make first (from a suggestion, a
 * template or blank), which of the person's nodes it brings, and who leads.
 * The same rules as the web form (`apps/node-web/lib/crew.ts`).
 */

/** A node the crew form will make. `createdId` is set once it exists, so a retry does not make it twice. */
export type DraftNode = {
  key: string;
  templateId: string | null;
  name: string;
  slug: string;
  slugEdited?: boolean;
  role: string;
  charter: string;
  look: NodeAppearance;
  createdId?: string;
};

/** The lead: `new:<row key>` or `node:<node id>`. */
export type LeadPick = `new:${string}` | `node:${string}`;

const norm = (value: string) => value.trim().toLowerCase();

let counter = 0;
const nextKey = () => `draft-${(counter += 1)}`;

/** A new node row, from a template or blank, whose name and handle clash with nothing taken. */
export function draftNode(template: NodeTemplate | undefined, taken: ReadonlySet<string>, index: number, handles: ReadonlySet<string>): DraftNode {
  const name = uniqueName(template?.name ?? 'New node', taken);
  return {
    key: nextKey(),
    templateId: template?.id ?? null,
    name,
    slug: handleForName(name, template, handles),
    role: template?.role ?? 'assistant',
    charter: template?.charter ?? '',
    look: template ? pickerLook(template.avatar) : blankLook(index),
  };
}

/** Add one row (blank, or from a template) after the rows already there. */
export function addRow(rows: readonly DraftNode[], template: NodeTemplate | undefined, existing: { names: readonly string[]; handles: readonly string[] }): DraftNode[] {
  const taken = new Set([...existing.names, ...rows.map((row) => row.name)].map(norm));
  const handles = new Set([...existing.handles, ...rows.map((row) => row.slug)]);
  return [...rows, draftNode(template, taken, existing.names.length + rows.length, handles)];
}

/** The rows a crew suggestion proposes, and which of them leads. */
export function crewDraft(crew: CrewTemplate, templates: readonly NodeTemplate[], existing: { names: readonly string[]; handles: readonly string[] }): { rows: DraftNode[]; lead: LeadPick | null } {
  const taken = new Set(existing.names.map(norm));
  const handles = new Set(existing.handles);
  const rows: DraftNode[] = [];
  let lead: LeadPick | null = null;
  crew.nodes.forEach((id, index) => {
    const template = templates.find((row) => row.id === id);
    if (!template) return;
    const row = draftNode(template, taken, index, handles);
    taken.add(norm(row.name));
    handles.add(row.slug);
    rows.push(row);
    if (id === crew.lead && !lead) lead = `new:${row.key}`;
  });
  return { rows, lead: lead ?? (rows[0] ? `new:${rows[0].key}` : null) };
}

/** A row's name changed: its handle follows unless the person edited it, unique among their nodes and the other rows. */
export function renameRow(rows: readonly DraftNode[], key: string, name: string, existingHandles: readonly string[], templates: readonly NodeTemplate[]): DraftNode[] {
  return rows.map((row) => {
    if (row.key !== key) return row;
    if (row.slugEdited) return { ...row, name };
    const taken = new Set([...existingHandles, ...rows.filter((other) => other.key !== key).map((other) => other.slug)]);
    return { ...row, name, slug: handleForName(name, templates.find((item) => item.id === row.templateId), taken) };
  });
}

/** Why each new row cannot be made as it is, by row key: no name, a name taken, or two rows with one name. */
export function nameProblems(rows: readonly DraftNode[], existingNames: readonly string[]): Record<string, string> {
  const problems: Record<string, string> = {};
  const existing = new Set(existingNames.map(norm));
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(norm(row.name), (counts.get(norm(row.name)) ?? 0) + 1);
  for (const row of rows) {
    if (row.createdId) continue;
    const name = row.name.trim();
    if (!name) problems[row.key] = 'Give it a name.';
    else if (existing.has(norm(name))) problems[row.key] = `You already have a node called “${name}”.`;
    else if ((counts.get(norm(name)) ?? 0) > 1) problems[row.key] = `Two new nodes are called “${name}”.`;
  }
  return problems;
}

/** Why each new row's handle cannot be used, by row key. */
export function handleProblems(rows: readonly DraftNode[], existingHandles: readonly string[]): Record<string, string> {
  const problems: Record<string, string> = {};
  const existing = new Set(existingHandles);
  const counts = new Map<string, number>();
  for (const row of rows) if (!row.createdId) counts.set(row.slug, (counts.get(row.slug) ?? 0) + 1);
  for (const row of rows) {
    if (row.createdId) continue;
    const problem = handleProblem(row.slug, existing) ?? ((counts.get(row.slug) ?? 0) > 1 ? `Two new nodes are @${row.slug}.` : null);
    if (problem) problems[row.key] = problem;
  }
  return problems;
}

/** The lead that applies: the one picked while it is still in the crew, else the first new row, else the first picked node. */
export function pickLead(lead: LeadPick | null, rows: readonly DraftNode[], nodeIds: readonly string[]): LeadPick | null {
  const options: LeadPick[] = [...rows.map((row) => `new:${row.key}` as const), ...nodeIds.map((id) => `node:${id}` as const)];
  return lead && options.includes(lead) ? lead : (options[0] ?? null);
}

/** The lead's node id once the new rows exist (`made`: row key → node id). */
export function leadNodeId(lead: LeadPick | null, made: ReadonlyMap<string, string>): string | undefined {
  if (!lead) return undefined;
  if (lead.startsWith('new:')) return made.get(lead.slice(4));
  return lead.slice(5);
}
