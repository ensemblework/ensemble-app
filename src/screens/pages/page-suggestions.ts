import type { MentionEntity } from '@/api/hub/pages-mentions';
import type { IconName } from '@/components/icon';
import type { BlockKind, SuggestionChoice } from '@/dom/page-editor/commands';

/**
 * What the `@` and `/` lists show, ported from the web (`apps/hub-web/lib/mentions/menu.ts`,
 * `components/editor/editor-commands.ts`, `packages/shared-types/src/mentions.ts`) so the same
 * typing finds the same things. Pure, for `page-suggestions.test.ts`.
 *
 * `@` lists the groups; `@people:` scopes to one kind and `@people:mi` searches inside it;
 * anything else (`@mira`) searches every kind, best match first. The phone leaves out what it
 * cannot do yet: Ask Ensemble, New diagram, and the `/` commands that upload or typeset (Image,
 * File, Equation).
 */

export type SuggestionRow = {
  key: string;
  title: string;
  detail?: string;
  /** A line icon, or a short text mark (H1, H2, H3). */
  icon?: IconName;
  glyph?: string;
  /** The kind, beside an entity found by an unscoped search ("Person", "Page"). */
  badge?: string;
  /** What picking it puts in the page; `newPage` makes a page inside this one first. */
  choice: SuggestionChoice | { type: 'newPage' } | null;
};

type MentionKind = 'people' | 'project' | 'repo' | 'task' | 'deliverable' | 'skill' | 'diagram' | 'plot' | 'dataset' | 'file' | 'page' | 'meeting' | 'date';

const MENTION_ALIASES: Record<string, MentionKind> = {
  person: 'people',
  people: 'people',
  project: 'project',
  projects: 'project',
  repo: 'repo',
  repository: 'repo',
  task: 'task',
  tasks: 'task',
  todo: 'task',
  deliverable: 'deliverable',
  deliverables: 'deliverable',
  skill: 'skill',
  skills: 'skill',
  diagram: 'diagram',
  diagrams: 'diagram',
  plot: 'plot',
  plots: 'plot',
  dataset: 'dataset',
  data: 'dataset',
  file: 'file',
  files: 'file',
  attachment: 'file',
  page: 'page',
  pages: 'page',
  doc: 'page',
  meeting: 'meeting',
  meetings: 'meeting',
  notes: 'meeting',
  date: 'date',
};

export function mentionAlias(word: string): MentionKind | null {
  const key = word.toLowerCase();
  return Object.prototype.hasOwnProperty.call(MENTION_ALIASES, key) ? MENTION_ALIASES[key]! : null;
}

/** `people:mi` → people, `mi`. */
export function mentionQuery(query: string): { kind: MentionKind; search: string } | null {
  const colon = query.indexOf(':');
  if (colon < 0) return null;
  const kind = mentionAlias(query.slice(0, colon));
  return kind ? { kind, search: query.slice(colon + 1).trim() } : null;
}

const GROUPS: { kind: MentionKind; label: string; detail: string }[] = [
  { kind: 'people', label: 'People', detail: 'Mention someone in your workspace' },
  { kind: 'project', label: 'Projects', detail: 'Link a project' },
  { kind: 'repo', label: 'Repositories', detail: 'Link a repository' },
  { kind: 'task', label: 'Tasks / todos', detail: 'Refer to another task' },
  { kind: 'deliverable', label: 'Deliverables', detail: 'Link an outcome' },
  { kind: 'skill', label: 'Skills', detail: 'Reference a personal skill' },
  { kind: 'diagram', label: 'Diagrams', detail: 'Link a block diagram' },
  { kind: 'plot', label: 'Plots', detail: 'Browse plot spaces, tiles, and data files' },
  { kind: 'file', label: 'Files', detail: 'Attach a file you uploaded or imported' },
  { kind: 'page', label: 'Pages', detail: 'Link a page' },
  { kind: 'meeting', label: 'Meeting notes', detail: 'Link meeting notes' },
  { kind: 'date', label: 'Date & time', detail: 'Mention a date without changing the due date' },
];

const GROUP_WORDS: Record<string, string[]> = {
  people: ['people', 'person'],
  project: ['project', 'projects'],
  repo: ['repo', 'repository'],
  task: ['task', 'tasks', 'todo'],
  deliverable: ['deliverable', 'deliverables'],
  skill: ['skill', 'skills'],
  diagram: ['diagram', 'diagrams'],
  plot: ['plot', 'plots', 'data', 'dataset'],
  file: ['file', 'files', 'attachment'],
  page: ['page', 'pages', 'doc'],
  meeting: ['meeting', 'meetings', 'notes'],
  date: ['date'],
};

const KIND_LABEL: Record<string, string> = {
  people: 'Person',
  project: 'Project',
  repo: 'Repository',
  task: 'Task',
  deliverable: 'Deliverable',
  skill: 'Skill',
  diagram: 'Diagram',
  plot: 'Plot',
  dataset: 'Data file',
  file: 'File',
  page: 'Page',
  meeting: 'Meeting notes',
  date: 'Date',
};

export const KIND_ICON: Record<string, IconName> = {
  people: 'person',
  project: 'folder',
  repo: 'git',
  task: 'checkbox',
  deliverable: 'target',
  skill: 'puzzle',
  diagram: 'diagram',
  plot: 'metrics',
  dataset: 'metrics',
  file: 'file',
  page: 'document',
  meeting: 'group',
  date: 'calendar',
};

/** When two matches are equally good, the kind people reach for most comes first. */
const KIND_ORDER = ['people', 'project', 'task', 'page', 'meeting', 'deliverable', 'file', 'diagram', 'plot', 'dataset', 'repo', 'skill'];
const UNSCOPED_LIMIT = 10;
const SCOPED_LIMIT = 40;

/** 0 exact, 1 starts with, 2 a word starts with, 3 contains, null no match. Case-insensitive. */
export function matchQuality(text: string, needle: string): number | null {
  const value = text.toLowerCase();
  if (!needle) return 0;
  if (value === needle) return 0;
  if (value.startsWith(needle)) return 1;
  let found = false;
  for (let at = value.indexOf(needle); at >= 0; at = value.indexOf(needle, at + 1)) {
    found = true;
    if (/[^\p{L}\p{N}]/u.test(value[at - 1] ?? ' ')) return 2;
  }
  return found ? 3 : null;
}

function entityQuality(row: MentionEntity, needle: string): number | null {
  const label = matchQuality(row.label, needle);
  if (label !== null) return label;
  if (row.kind !== 'people' || !row.detail) return null;
  const detail = matchQuality(row.detail, needle);
  return detail === null ? null : detail <= 2 ? 4 : 5;
}

const AUTOMATED_WORD = /^(?:no-?reply|do-?not-?reply|notifications?|alerts?|support|updates?|news(?:letter)?|mailer(?:-daemon)?|digest|billing|info|hello|team|admin|service)$/i;

/** Mail senders such as `alerts` or `support`: kept, after people with real names that match as well. */
export function looksAutomated(label: string): boolean {
  const name = label.trim();
  if (!name || /[@_]/.test(name)) return true;
  if (/\s/.test(name)) return false;
  return !/\p{Lu}/u.test(name) || AUTOMATED_WORD.test(name);
}

type Ranked = { row: SuggestionRow; quality: number; automated: boolean; tier: number; kind: number; index: number };

const byRank = (a: Ranked, b: Ranked) => a.quality - b.quality || Number(a.automated) - Number(b.automated) || a.tier - b.tier || a.kind - b.kind || a.index - b.index;

function kindRank(kind: string): number {
  const at = KIND_ORDER.indexOf(kind);
  return at < 0 ? KIND_ORDER.length : at;
}

function groupRow(group: { kind: MentionKind; label: string; detail: string }): SuggestionRow {
  return { key: `group:${group.kind}`, title: group.label, detail: group.detail, icon: KIND_ICON[group.kind], choice: { type: 'text', text: `@${group.kind}:` } };
}

function entityRow(row: MentionEntity, badge?: string): SuggestionRow {
  return {
    key: `entity:${row.kind}:${row.id}`,
    title: row.label,
    detail: row.kind === 'task' ? taskStatus(row.detail) : row.detail || undefined,
    icon: KIND_ICON[row.kind] ?? 'document',
    badge,
    choice: { type: 'mention', kind: row.kind, id: row.id, label: row.label },
  };
}

const STATUS: Record<string, string> = { proposed: 'Proposed', todo: 'To do', in_progress: 'In progress', waiting_approval: 'Waiting', blocked: 'Blocked', done: 'Done', dropped: 'Dropped' };
const taskStatus = (status: string) => (status ? (STATUS[status] ?? status) : undefined);

/** `YYYY-MM-DD` of a date in the phone's time zone. */
export function isoDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A typed date (`2026-12-24` or `2026-12-24 09:30`) as a date mention, or null (`dateMention` in shared-types). */
export function dateMention(value: string): { id: string; label: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2})?$/.test(value)) return null;
  const dateOnly = value.length === 10;
  const date = new Date(dateOnly ? `${value}T12:00:00` : value.replace(' ', 'T'));
  if (!Number.isFinite(date.getTime())) return null;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (date.getFullYear() !== year || date.getMonth() + 1 !== month || date.getDate() !== day) return null;
  const label = new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: 'short', day: 'numeric', ...(dateOnly ? {} : { hour: '2-digit', minute: '2-digit' }) }).format(date);
  return { id: dateOnly ? value : date.toISOString(), label };
}

export function dateRows(search: string, now = new Date()): SuggestionRow[] {
  const add = (days: number) => {
    const date = new Date(now);
    date.setDate(date.getDate() + days);
    return date;
  };
  const presets: [string, Date][] = [
    ['Today', now],
    ['Tomorrow', add(1)],
    ['Next Monday', add((8 - now.getDay()) % 7 || 7)],
    ['In a week', add(7)],
  ];
  const rows: SuggestionRow[] = [];
  const typed = dateMention(search.trim());
  if (typed) rows.push({ key: `date:${typed.id}`, title: typed.label, detail: 'The date you typed', icon: 'calendar', choice: { type: 'mention', kind: 'date', ...typed } });
  for (const [name, date] of presets) {
    if (search && !name.toLowerCase().includes(search.trim().toLowerCase())) continue;
    const mention = dateMention(isoDate(date));
    if (mention) rows.push({ key: `date:${name}`, title: mention.label, detail: name, icon: 'calendar', choice: { type: 'mention', kind: 'date', ...mention } });
  }
  if (!rows.length) rows.push({ key: 'date:hint', title: 'Type a date', detail: 'YYYY-MM-DD or YYYY-MM-DD HH:MM', icon: 'calendar', choice: null });
  return rows;
}

function plotRows(search: string, rows: MentionEntity[]): SuggestionRow[] {
  const parts = search.split(':');
  const parent = parts.length > 1 ? parts.shift()!.trim().toLowerCase() : null;
  const needle = parts.join(':').trim().toLowerCase();
  if (parent) {
    const space = rows.find((row) => row.isSpace && (row.id.toLowerCase() === parent || row.label.toLowerCase() === parent));
    const parentId = space?.id ?? (parent === 'data' || parent === 'data files' ? 'data' : parent === 'saved' || parent === 'saved plots' ? 'saved' : null);
    if (!parentId) return [];
    return rows
      .filter((row) => row.parentId === parentId && row.label.toLowerCase().includes(needle))
      .slice(0, SCOPED_LIMIT)
      .map((row) => entityRow(row));
  }
  const spaces = rows
    .filter((row) => row.isSpace && row.label.toLowerCase().includes(needle))
    .map((row): SuggestionRow => ({ key: `space:${row.id}`, title: row.label, detail: row.detail || 'Plot space', icon: 'metrics', choice: { type: 'text', text: `@plots:${row.id}:` } }));
  const saved: SuggestionRow[] =
    'saved plots'.includes(needle) && rows.some((row) => row.parentId === 'saved')
      ? [{ key: 'space:saved', title: 'Saved plots', detail: 'Browse saved charts', icon: 'metrics', choice: { type: 'text', text: '@plots:saved:' } }]
      : [];
  const data = rows
    .filter((row) => row.kind === 'dataset' && row.label.toLowerCase().includes(needle))
    .slice(0, 30)
    .map((row) => entityRow(row));
  return [...spaces, ...saved, ...data];
}

function scopedRows(kind: MentionKind, search: string, rows: MentionEntity[]): SuggestionRow[] {
  if (kind === 'date') return dateRows(search);
  if (kind === 'plot') return plotRows(search, rows);
  const needle = search.trim().toLowerCase();
  const ranked: Ranked[] = [];
  rows.forEach((row, index) => {
    if (row.kind !== kind || row.isSpace) return;
    const quality = entityQuality(row, needle);
    if (quality === null) return;
    ranked.push({ row: entityRow(row), quality, automated: row.kind === 'people' && looksAutomated(row.label), tier: 0, kind: 0, index });
  });
  return ranked
    .sort(byRank)
    .slice(0, SCOPED_LIMIT)
    .map((entry) => entry.row);
}

/**
 * The `@` list for what follows `@`. Diagrams and plots show when the server lists any (it lists
 * them only when their module is on).
 */
export function mentionRows(query: string, entities: readonly MentionEntity[]): SuggestionRow[] {
  const has = (kind: string) => entities.some((row) => row.kind === kind);
  const allowed = (kind: string) => (kind !== 'diagram' || has('diagram')) && (kind !== 'plot' && kind !== 'dataset' ? true : has('plot') || has('dataset'));
  const groups = GROUPS.filter((group) => allowed(group.kind));
  const needle = query.trim().toLowerCase();
  if (!needle) return groups.map(groupRow);

  const typed = mentionQuery(query);
  if (typed) return allowed(typed.kind) ? scopedRows(typed.kind, typed.search, [...entities]) : [];
  const bare = mentionAlias(needle);
  if (bare && allowed(bare)) {
    const group = GROUPS.find((row) => row.kind === bare);
    return [...(group ? [groupRow(group)] : []), ...scopedRows(bare, '', [...entities])];
  }

  const ranked: Ranked[] = [];
  entities.forEach((row, index) => {
    if (!allowed(row.kind)) return;
    if (row.isSpace) {
      const quality = matchQuality(row.label, needle);
      if (quality !== null) {
        ranked.push({
          row: { key: `space:${row.id}`, title: row.label, detail: row.detail || 'Plot space', icon: 'metrics', choice: { type: 'text', text: `@plots:${row.id}:` } },
          quality,
          automated: false,
          tier: 1,
          kind: kindRank('plot'),
          index,
        });
      }
      return;
    }
    const quality = entityQuality(row, needle);
    if (quality === null) return;
    ranked.push({ row: entityRow(row, KIND_LABEL[row.kind] ?? row.kind), quality, automated: row.kind === 'people' && looksAutomated(row.label), tier: 0, kind: kindRank(row.kind), index });
  });
  groups.forEach((group, index) => {
    const words = [group.label, ...(GROUP_WORDS[group.kind] ?? [])];
    const quality = Math.min(...words.map((word) => matchQuality(word, needle) ?? 9));
    if (quality < 9) ranked.push({ row: groupRow(group), quality, automated: false, tier: 1, kind: 0, index });
  });
  return ranked
    .sort(byRank)
    .slice(0, UNSCOPED_LIMIT)
    .map((entry) => entry.row);
}

type BlockCommand = { id: string; label: string; detail: string; aliases: string; block?: BlockKind; icon?: IconName; glyph?: string };

/** The web's `/` commands the phone can do, in the web's order and words. */
export const BLOCK_COMMANDS: readonly BlockCommand[] = [
  { id: 'text', label: 'Text', detail: 'A plain paragraph', aliases: 'paragraph normal', block: 'paragraph', icon: 'textFormat' },
  { id: 'h1', label: 'Heading 1', detail: 'Large section heading', aliases: 'heading1 title', block: 'heading1', glyph: 'H1' },
  { id: 'h2', label: 'Heading 2', detail: 'Medium section heading', aliases: 'heading2 subtitle', block: 'heading2', glyph: 'H2' },
  { id: 'h3', label: 'Heading 3', detail: 'Small section heading', aliases: 'heading3', block: 'heading3', glyph: 'H3' },
  { id: 'bullet-list', label: 'Bulleted list', detail: 'A simple list', aliases: 'bullet unordered ul', block: 'bulletList', icon: 'list' },
  { id: 'list', label: 'Numbered list', detail: 'An ordered list', aliases: 'number ordered ol', block: 'orderedList', icon: 'numberedList' },
  { id: 'check-list', label: 'Checklist', detail: 'Tick off individual items', aliases: 'checklist todo checkbox task', block: 'taskList', icon: 'checklist' },
  { id: 'code', label: 'Code', detail: 'A fenced code block', aliases: 'codeblock snippet', block: 'codeBlock', icon: 'inlineCode' },
  { id: 'table', label: 'Table', detail: 'A header plus one row of data', aliases: 'grid', block: 'table', icon: 'table' },
  { id: 'toggle', label: 'Collapsible block', detail: 'A summary with any blocks inside', aliases: 'toggle collapse collapsible details disclosure', block: 'toggle', icon: 'toggle' },
  { id: 'quote', label: 'Quote', detail: 'Call out a passage', aliases: 'blockquote citation', block: 'blockquote', icon: 'quote' },
  { id: 'divider', label: 'Divider', detail: 'Separate sections', aliases: 'hr rule line separator', block: 'divider', icon: 'divider' },
  { id: 'page', label: 'Page', detail: 'A new page inside this one', aliases: 'subpage sub-page nested child new doc document note', icon: 'document' },
  { id: 'space', label: 'Writing space', detail: 'Room to write or draw by hand', aliases: 'space room pen pencil stylus handwriting draw ink blank gap', block: 'space', icon: 'inkPen' },
];

function commandRow(command: BlockCommand): SuggestionRow {
  return {
    key: `block:${command.id}`,
    title: command.label,
    detail: command.detail,
    icon: command.icon,
    glyph: command.glyph,
    choice: command.block ? { type: 'block', block: command.block } : { type: 'newPage' },
  };
}

/**
 * The `/` list (`matchCommands` on the web). `pages: false` leaves out Page (a page nested too
 * deep). Writing space only with `spaces` (drawings on, as the web offers it).
 * A table typed inside a table goes after it (`insertBlock` in the editor).
 */
export function slashRows(query: string, options: { pages?: boolean; spaces?: boolean } = {}): SuggestionRow[] {
  const needle = query.toLowerCase().replace(/[\s_-]/g, '');
  return BLOCK_COMMANDS.filter((command) => `${command.id} ${command.label} ${command.aliases}`.toLowerCase().replace(/[\s_-]/g, '').includes(needle))
    .filter((command) => command.id !== 'page' || options.pages !== false)
    .filter((command) => command.id !== 'space' || options.spaces === true)
    .slice()
    .sort((a, b) => Number(b.id.replace(/-/g, '') === needle) - Number(a.id.replace(/-/g, '') === needle))
    .map(commandRow);
}

/** Remove writing space, first in the + panel while the caret is in a space (the web's block menu has it). */
function removeSpaceRow(hasText: boolean): SuggestionRow {
  return {
    key: 'block:remove-space',
    title: 'Remove writing space',
    detail: hasText ? 'Its text stays as a line' : 'Undo brings it back, with its ink',
    icon: 'collapseSpace',
    choice: { type: 'removeSpace' },
  };
}

/**
 * The + panel: every block the phone puts in, as a new block after the caret's, and Remove writing space first while
 * the caret is in one (with drawings off too: a space already on a page can always be removed).
 */
export function insertRows(options: { pages?: boolean; spaces?: boolean; inSpace?: boolean; spaceHasText?: boolean } = {}): SuggestionRow[] {
  const rows = slashRows('', options);
  return options.inSpace ? [removeSpaceRow(Boolean(options.spaceHasText)), ...rows] : rows;
}
