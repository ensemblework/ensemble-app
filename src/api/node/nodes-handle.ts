/**
 * Names and @handles of nodes, as Ensemble makes and checks them
 * (`Slug` in `apps/hub-api/src/node/routes.ts`; the web client's
 * `apps/node-web/lib/crew.ts`). The server checks them again; these let the
 * form say what is wrong before a round trip.
 */

/** Handles that mention every node in a room: no node may have them (`SPECIAL_MENTIONS` on the server). */
export const SPECIAL_HANDLES: readonly string[] = ['everyone', 'nodes'];
export const HANDLE_MAX = 24;
export const NAME_MAX = 60;
export const ROLE_MAX = 40;
export const CHARTER_MAX = 8000;
export const CREW_TITLE_MAX = 80;

const norm = (value: string) => value.trim().toLowerCase();

/** A handle from a name: lowercase letters, digits and dashes, at most 24 characters; "" when nothing is left. */
export function handleFrom(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, HANDLE_MAX)
    .replace(/-+$/g, '');
}

/** `base`, or `base-2`, `base-3`… when that handle is taken or special (as Ensemble numbers handles). */
export function uniqueHandle(base: string, taken: ReadonlySet<string>): string {
  const clean = handleFrom(base) || 'node';
  const free = (handle: string) => !taken.has(handle) && !SPECIAL_HANDLES.includes(handle);
  if (free(clean)) return clean;
  for (let n = 2; ; n += 1) {
    const next = `${clean.slice(0, HANDLE_MAX - String(n).length - 1).replace(/-+$/g, '')}-${n}`;
    if (free(next)) return next;
  }
}

/** The handle a node gets from its name: its template's handle while it keeps the template's name, made unique. */
export function handleForName(name: string, template: { name: string; slug: string } | null | undefined, taken: ReadonlySet<string>): string {
  if (!name.trim()) return '';
  return uniqueHandle(template && norm(name) === norm(template.name) ? template.slug : name, taken);
}

/** What a person types in a handle box: no leading @, lowercase, spaces as dashes. */
export function handleInput(value: string): string {
  return value.replace(/^\s*@/, '').toLowerCase().replace(/\s+/g, '-');
}

/** Why a handle cannot be used, or null. `taken` holds the person's other nodes' handles. */
export function handleProblem(handle: string, taken: ReadonlySet<string>): string | null {
  const value = handle.trim();
  if (!value) return 'Give it a handle.';
  if (value.length > HANDLE_MAX) return `Up to ${HANDLE_MAX} characters.`;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(value)) return 'Use lowercase letters, digits and dashes, starting with a letter or a digit.';
  if (SPECIAL_HANDLES.includes(value)) return `@${value} mentions every node. Pick another handle.`;
  if (taken.has(value)) return `Another of your nodes is already @${value}. Pick another handle.`;
  return null;
}

/** Why a node name cannot be used, or null. `taken` holds the person's other nodes' names. */
export function nameProblem(name: string, taken: readonly string[]): string | null {
  const value = name.trim();
  if (!value) return 'Give it a name.';
  if (value.length > NAME_MAX) return `Up to ${NAME_MAX} characters.`;
  if (taken.some((other) => norm(other) === norm(value))) return `You already have a node called “${value}”. Pick another name.`;
  return null;
}

/** `base`, or `base 2`, `base 3`… when that name is taken (as the server numbers a template's name). */
export function uniqueName(base: string, taken: ReadonlySet<string>, max = NAME_MAX): string {
  const clean = base.trim().slice(0, max) || 'Node';
  if (!taken.has(norm(clean))) return clean;
  for (let n = 2; ; n += 1) {
    const candidate = `${clean.slice(0, max - String(n).length - 1)} ${n}`;
    if (!taken.has(norm(candidate))) return candidate;
  }
}

/** A crew or room title already used by one of the person's own crews or rooms (case ignored). */
export function titleTaken(title: string, titles: readonly string[]): boolean {
  return titles.some((other) => norm(other) === norm(title));
}

/** Which field a refusal from Ensemble belongs to when making or renaming a node: its name, its handle, or neither. */
export function refusedField(status: number, message: string): 'name' | 'slug' | null {
  if (status !== 409 && status !== 400) return null;
  if (/node called/i.test(message)) return 'name';
  if (/handle|mentions every node|lowercase letters, digits and dashes/i.test(message)) return 'slug';
  return null;
}
