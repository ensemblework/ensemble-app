import type { IconName } from '@/components/icon';

/**
 * Traces, as the Claude iPhone app draws them: one short row per run of
 * thinking and tool calls ("Read 5 files ›", "Searched the web ›", "Worked
 * for 2m 38s ›"), and a sheet with the run as a timeline (thoughts as bullet
 * lines, each tool call as an icon, a short title and one line of detail).
 *
 * Pure: the same words for Agents threads (a coding agent's run steps) and
 * Node chats (a node's tools). Raw tool names and inputs from Claude Code,
 * Codex, Cursor, Copilot, Gemini and other ACP agents, and Node's own tools,
 * become a few plain words. Unit tested in `trace-model.test.ts`.
 */

// ---------- Input ----------

export type TraceState = 'running' | 'ok' | 'failed';

export type TraceStep =
  /** What the agent thought, or a message it wrote on the way (shown as a bullet line). */
  | { type: 'thought'; key: string; text: string; ms?: number | null }
  /** A tool call. `input` is the raw arguments (an object or a JSON string); `summary` the engine's own line, if any. */
  | { type: 'tool'; key: string; name: string; input?: unknown; summary?: string | null; state: TraceState }
  /** A line from the agent's program rather than the agent ("Remote index: queued …"). */
  | { type: 'note'; key: string; text: string };

// ---------- Tool calls in words ----------

export type ToolKind = 'read' | 'list' | 'search' | 'web' | 'fetch' | 'edit' | 'command' | 'plan' | 'agent' | 'image' | 'save' | 'other';

const KIND_ICON: Record<ToolKind, IconName> = {
  read: 'document',
  list: 'folder',
  search: 'search',
  web: 'globe',
  fetch: 'globe',
  edit: 'pencil',
  command: 'terminal',
  plan: 'checklist',
  agent: 'ensemble',
  image: 'photo',
  save: 'download',
  other: 'wrench',
};

/** The tool's name without its server (`mcp__github__list_issues` → `list_issues`) and helper prefix. */
function bareName(name: string): string {
  return name
    .trim()
    .replace(/^sub-agent:\s*/i, '')
    .replace(/^mcp__[^_]+(?:_[^_]+)*?__/, '')
    .replace(/^(hub|node|apps)_/, '');
}

function record(input: unknown): Record<string, unknown> {
  if (input && typeof input === 'object' && !Array.isArray(input)) return input as Record<string, unknown>;
  if (typeof input === 'string' && input.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(input) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      // Not JSON: no arguments to read.
    }
  }
  return {};
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function pick(input: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = str(input[key]);
    if (value) return value;
  }
  return null;
}

const PATH_KEYS = ['file_path', 'filePath', 'path', 'target_file', 'notebook_path', 'filename', 'file', 'absolute_path', 'dir_path', 'directory'];
const COMMAND_KEYS = ['command', 'cmd', 'commandLine', 'script'];

/** `bash -lc "pnpm test"` → `pnpm test`; an array command is joined. */
export function commandOf(input: Record<string, unknown>): string | null {
  let value: unknown = null;
  for (const key of COMMAND_KEYS) {
    if (input[key] != null) {
      value = input[key];
      break;
    }
  }
  const text = Array.isArray(value) ? value.filter((part) => typeof part === 'string').join(' ') : str(value);
  if (!text) return null;
  const wrapped = /^(?:\/bin\/)?(?:ba|z)?sh\s+-l?c\s+(['"])([\s\S]*)\1$/.exec(text.trim());
  return (wrapped ? wrapped[2]! : text).trim();
}

/** A path made short for one line: the last three folders at most, no home or drive. */
export function shortPath(path: string): string {
  const clean = path.trim().replace(/^file:\/\//, '').replace(/[\\/]+$/, '');
  const parts = clean.split(/[\\/]+/).filter(Boolean);
  return parts.length > 3 ? parts.slice(-3).join('/') : parts.join('/') || clean;
}

function baseName(path: string): string {
  const parts = path.trim().replace(/[\\/]+$/, '').split(/[\\/]+/);
  return parts[parts.length - 1] || path;
}

function folderOf(path: string): string | null {
  const parts = path.trim().replace(/[\\/]+$/, '').split(/[\\/]+/).filter(Boolean);
  return parts.length > 1 ? shortPath(parts.slice(0, -1).join('/')) : null;
}

/** "https://arxiv.org/abs/2005.11401?x=1" → "arxiv.org/abs/2005.11401". */
export function shortUrl(url: string): string {
  return url.trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/[?#].*$/, '').replace(/\/$/, '');
}

/** Words a person wrote as the tool's name ("Deep research", "Read page"), not an identifier. */
function isWords(name: string): boolean {
  return /\s/.test(name.trim()) && !/[_]/.test(name);
}

/** `browser_open` → "Browser open"; `listIssues` → "List issues". */
export function humanName(name: string): string {
  const words = bareName(name)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_\-.]+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Tool';
}

/** What kind of work a tool call is, whichever agent made it. */
export function toolKind(name: string, input?: unknown): ToolKind {
  const args = record(input);
  const n = bareName(name).toLowerCase().replace(/\s+/g, '_');
  // Anthropic's text editor tool says what it does in `command`: `view` reads, the rest edit.
  if (/^(str_replace_(based_)?edit(or|_tool)|text_editor)$/.test(n)) return str(args.command) === 'view' ? 'read' : 'edit';
  if (/screenshot|capture/.test(n)) return 'image';
  if (/^(save_file|save|upload_file|save_to_files)$/.test(n)) return 'save';
  if (/web_?search|search_web|google_search|^search_the_web$/.test(n)) return 'web';
  if (/web_?fetch|^fetch|fetch_url|read_url|read_page|browse|browser|open_url|open_tab|^navigate/.test(n)) return 'fetch';
  if (/^(todo_?write|update_?plan|plan|update_todos?)$/.test(n)) return 'plan';
  if (/^(task|agent|sub_?agent|spawn_agent|start_helper)$/.test(n) || /^sub-agent:/i.test(name.trim())) return 'agent';
  if (/^(bash|shell|execute|exec|exec_command|command|command_?execution|run_?command|run_shell_command|run_in_terminal|terminal|powershell|local_shell)$/.test(n)) return 'command';
  if (/^(ls|list_?dir|list_directory|listdir|list_files)$/.test(n)) return 'list';
  if (/edit|write|file_?change|apply_?patch|patch|str_replace|create_file|^create$|multi_?edit|notebook_?edit|delete_file|move_file|rename_file|replace/.test(n)) return 'edit';
  if (/^(read|view|cat|open_file|read_file|readfile|get_file|read_many_files|read_notebook)$/.test(n)) return 'read';
  if (/(^|_)(grep|glob|search|find|rg|ripgrep|codebase_search)(_|$)/.test(n)) return 'search';
  // Any other tool given a command line runs it.
  if (commandOf(args)) return 'command';
  return 'other';
}

export type ToolWords = {
  kind: ToolKind;
  icon: IconName;
  /** "Read thread.tsx", "Searched the web", "Ran pnpm test". */
  title: string;
  /** One line under it: a folder, a query, a command. */
  detail: string | null;
  /** More to read when the row is opened (a whole command, a long query); null when the detail says it all. */
  more: string | null;
};

/** About how many characters of detail fit on one line of the sheet. */
const DETAIL_LINE = 44;

function oneLine(text: string, max = 160): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

/**
 * A tool call in a few words. `running` gives "Reading thread.tsx" instead
 * of "Read thread.tsx".
 */
export function describeTool(name: string, input: unknown, summary: string | null | undefined, running = false): ToolWords {
  const args = record(input);
  const kind = toolKind(name, args);
  const icon = KIND_ICON[kind];
  const note = str(summary);
  const path = pick(args, PATH_KEYS);
  const say = (done: string, now: string) => (running ? now : done);
  // A detail longer than one line on a phone opens in full when its row is tapped.
  const words = (title: string, detail: string | null, more: string | null = null): ToolWords => {
    const full = more ?? (detail && detail.length > DETAIL_LINE ? detail : null);
    return { kind, icon, title: oneLine(title, 80), detail: detail ? oneLine(detail) : null, more: full };
  };

  // Node's own tools already have names a person reads ("Search papers"): keep them, with the summary under.
  if (isWords(name) && !path && !commandOf(args)) return words(name.trim(), note);

  switch (kind) {
    case 'read':
      return path ? words(`${say('Read', 'Reading')} ${baseName(path)}`, folderOf(path)) : words(say('Read a file', 'Reading a file'), note);
    case 'list':
      return path ? words(`${say('Listed', 'Listing')} ${baseName(path)}`, folderOf(path)) : words(say('Listed a folder', 'Listing a folder'), note);
    case 'edit': {
      const files = Array.isArray(args.files) ? args.files : Array.isArray(args.changes) ? args.changes : null;
      if (files && files.length > 1) {
        const names = files.map((file) => (typeof file === 'string' ? file : str((file as { path?: unknown })?.path) ?? '')).filter(Boolean).map(baseName);
        return words(`${say('Edited', 'Editing')} ${files.length} files`, names.join(', '));
      }
      const one = path ?? (files?.length ? (typeof files[0] === 'string' ? files[0] : str((files[0] as { path?: unknown })?.path)) : null);
      const created = /^(write|create|create_file)$/i.test(bareName(name));
      const verb = created ? say('Wrote', 'Writing') : say('Edited', 'Editing');
      return one ? words(`${verb} ${baseName(one)}`, folderOf(one)) : words(say('Edited a file', 'Editing a file'), note);
    }
    case 'command': {
      const command = commandOf(args);
      const description = pick(args, ['description']);
      if (description) return words(description, command, command);
      if (command) return words(say('Ran a command', 'Running a command'), command, command.length > 60 || command.includes('\n') ? command : null);
      return words(say('Ran a command', 'Running a command'), note?.replace(/^(run|bash)\s+/i, '') ?? null);
    }
    case 'search': {
      const pattern = pick(args, ['pattern', 'query', 'regex', 'q', 'search']);
      const where = pick(args, ['path', 'glob', 'include', 'dir_path']);
      // A file pattern (`apps/*/package.json`) finds files; anything else searches inside them.
      const filePattern = pattern ? /[*?]/.test(pattern) && !/[\\^$()|+]/.test(pattern) : false;
      if (filePattern || /glob|find_files|list_files/.test(bareName(name).toLowerCase())) return words(say('Found files', 'Finding files'), pattern ?? where ?? note);
      return pattern ? words(`${say('Searched for', 'Searching for')} “${oneLine(pattern, 40)}”`, where ? shortPath(where) : null, pattern.length > 40 ? pattern : null) : words(say('Searched the code', 'Searching the code'), note);
    }
    case 'web': {
      const query = pick(args, ['query', 'q', 'search_query', 'prompt']) ?? note;
      return words(say('Searched the web', 'Searching the web'), query, query && query.length > 60 ? query : null);
    }
    case 'fetch': {
      const url = pick(args, ['url', 'href', 'uri']);
      return words(say('Read a web page', 'Reading a web page'), url ? shortUrl(url) : note);
    }
    case 'plan': {
      const todos = Array.isArray(args.todos) ? args.todos : Array.isArray(args.plan) ? args.plan : null;
      const done = todos?.filter((todo) => /^(completed|done)$/i.test(str((todo as { status?: unknown })?.status) ?? '')).length ?? 0;
      return words(say('Updated the plan', 'Updating the plan'), todos?.length ? `${done} of ${todos.length} done` : note);
    }
    case 'agent': {
      const task = pick(args, ['description', 'prompt', 'task']);
      return words(say('Ran a helper agent', 'Running a helper agent'), task ?? note, task && task.length > 60 ? task : null);
    }
    case 'image':
      return words(say('Took a screenshot', 'Taking a screenshot'), path ? baseName(path) : note);
    case 'save':
      return words(say('Saved a file', 'Saving a file'), path ? baseName(path) : note);
    case 'other': {
      const target = path ? shortPath(path) : pick(args, ['url', 'query', 'name', 'title', 'description']);
      return words(humanName(name), note ?? target);
    }
  }
}

// ---------- The row's words ----------

function plural(count: number, one: string, many: string) {
  return count === 1 ? one : `${count} ${many}`;
}

const PAST: Record<string, string> = {
  search: 'Searched',
  read: 'Read',
  save: 'Saved',
  open: 'Opened',
  list: 'Listed',
  get: 'Got',
  find: 'Found',
  fetch: 'Fetched',
  write: 'Wrote',
  create: 'Created',
  update: 'Updated',
  send: 'Sent',
  start: 'Started',
  run: 'Ran',
  check: 'Checked',
  make: 'Made',
  add: 'Added',
  browse: 'Browsed',
  take: 'Took',
  look: 'Looked',
  review: 'Reviewed',
  delete: 'Deleted',
  post: 'Posted',
  plan: 'Planned',
};

/** A tool's own name as something done: "Search papers" → "Searched papers"; "Deep research" → "Used Deep research". */
function pastPhrase(name: string, count: number): string {
  const [verb, ...rest] = name.trim().split(/\s+/);
  const past = verb ? PAST[verb.toLowerCase()] : undefined;
  const phrase = past ? [past, ...rest].join(' ') : `Used ${name.trim()}`;
  return count > 1 ? `${phrase} ${count} times` : phrase;
}

/** "Read 5 files", "Searched the web": what tool calls of one kind did, in a phrase. */
function kindPhrase(kind: ToolKind, count: number, names: readonly string[]): string {
  // A search tool with its own name (Node's "Search papers") says what it searched.
  if (kind === 'search' && names.length === 1 && !/^(Grep|Glob|Rg|Search|Find)$/i.test(names[0]!)) return pastPhrase(names[0]!, count);
  switch (kind) {
    case 'read':
      return `Read ${plural(count, 'a file', 'files')}`;
    case 'list':
      return `Listed ${plural(count, 'a folder', 'folders')}`;
    case 'search':
      return 'Searched the code';
    case 'web':
      return 'Searched the web';
    case 'fetch':
      return `Read ${plural(count, 'a web page', 'web pages')}`;
    case 'edit':
      return `Edited ${plural(count, 'a file', 'files')}`;
    case 'command':
      return `Ran ${plural(count, 'a command', 'commands')}`;
    case 'plan':
      return 'Updated the plan';
    case 'agent':
      return `Ran ${plural(count, 'a helper agent', 'helper agents')}`;
    case 'image':
      return `Took ${plural(count, 'a screenshot', 'screenshots')}`;
    case 'save':
      return `Saved ${plural(count, 'a file', 'files')}`;
    case 'other':
      // One tool used again and again keeps its own name ("Used Deep research 2 times").
      return names.length === 1 ? pastPhrase(names[0]!, count) : `Used ${plural(count, 'a tool', 'tools')}`;
  }
}

function lowerFirst(text: string) {
  return /^[A-Z][a-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

/** "12s", "3m 5s", "1h 4m". */
export function durationWords(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return seconds % 60 ? `${minutes}m ${seconds % 60}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
}

/** About what one row shows on a phone (beside a node's face, with "· 1 failed") before it is cut short. */
const LABEL_MAX = 32;

export type TraceLabel = {
  /** The row's words. */
  text: string;
  /** The icon before them; `dot` is thinking's 6 pt muted dot (no brain, no clock). */
  icon: IconName | 'dot';
  /** Something is still running: a spinner instead of the icon. */
  running: boolean;
  /** Tool calls that failed, said after the words. */
  failed: number;
};

/**
 * The words of one inline row: what is running now ("Reading thread.tsx"),
 * how long a finished turn worked ("Worked for 2m 38s", when `durationMs` is
 * given), or what the run did ("Read 5 files, ran 2 commands").
 */
export function traceLabel(steps: readonly TraceStep[], options: { live?: boolean; durationMs?: number | null } = {}): TraceLabel {
  const tools = steps.filter((step): step is Extract<TraceStep, { type: 'tool' }> => step.type === 'tool');
  const failed = tools.filter((tool) => tool.state === 'failed').length;
  const last = steps.at(-1);
  if (options.live) {
    const running = [...tools].reverse().find((tool) => tool.state === 'running');
    if (running) {
      const words = describeTool(running.name, running.input, running.summary, true);
      return { text: words.title, icon: words.icon, running: true, failed };
    }
    if (!last || last.type === 'thought') return { text: 'Thinking', icon: 'dot', running: true, failed };
  }
  if (options.durationMs != null && options.durationMs > 0) return { text: `Worked for ${durationWords(options.durationMs)}`, icon: 'tools', running: false, failed };
  if (!tools.length) {
    const thought = steps.filter((step): step is Extract<TraceStep, { type: 'thought' }> => step.type === 'thought');
    const ms = thought.reduce((sum, step) => sum + (step.ms ?? 0), 0);
    if (ms >= 1000) return { text: `Thought for ${durationWords(ms)}`, icon: 'dot', running: false, failed };
    return { text: thought.length ? 'Thought it through' : 'Notes', icon: thought.length ? 'dot' : 'info', running: false, failed };
  }
  // Each kind, the most used first (ties: the first used first).
  const kinds = new Map<ToolKind, { count: number; names: string[]; paths: Set<string> }>();
  for (const tool of tools) {
    const kind = toolKind(tool.name, tool.input);
    const entry = kinds.get(kind) ?? { count: 0, names: [], paths: new Set<string>() };
    entry.count += 1;
    const name = isWords(tool.name) ? tool.name.trim() : humanName(tool.name);
    if (!entry.names.includes(name)) entry.names.push(name);
    const path = pick(record(tool.input), PATH_KEYS);
    if (path) entry.paths.add(path);
    kinds.set(kind, entry);
  }
  const ranked = [...kinds.entries()].sort((a, b) => b[1].count - a[1].count);
  // Reading or editing the same file twice is still one file.
  const count = (kind: ToolKind, entry: { count: number; paths: Set<string> }) => ((kind === 'read' || kind === 'edit') && entry.paths.size ? entry.paths.size : entry.count);
  const phrases = ranked.map(([kind, entry]) => kindPhrase(kind, count(kind, entry), entry.names));
  const first = ranked[0]!;
  const icon = KIND_ICON[first[0]];
  if (phrases.length === 1) return { text: phrases[0]!, icon, running: false, failed };
  const rest = ranked.slice(2).reduce((sum, [, entry]) => sum + entry.count, 0);
  const text = rest ? `${phrases[0]}, ${lowerFirst(phrases[1]!)} and ${rest} more` : `${phrases[0]} and ${lowerFirst(phrases[1]!)}`;
  // A row is one short line: past that, the main thing and how many more.
  if (text.length <= LABEL_MAX) return { text, icon, running: false, failed };
  const others = tools.length - first[1].count;
  return { text: `${phrases[0]} and ${others} more`, icon, running: false, failed };
}

// ---------- The sheet's rows ----------

/** A sheet's title: the row's words, or their first phrase when they run long ("Searched papers 6 times"). */
export function sheetTitle(label: string): string {
  if (label.length <= 30) return label;
  const cut = label.search(/,\s| and /);
  return cut > 0 ? label.slice(0, cut) : label;
}

export type TraceRowView =
  | { type: 'thought'; key: string; title: string; body: string | null }
  /** `mono`: what opens under it is code (a command). */
  | { type: 'tool'; key: string; icon: IconName; title: string; detail: string | null; more: string | null; mono?: boolean; state: TraceState }
  | { type: 'note'; key: string; text: string };

/**
 * A thought as one bullet line: its bold heading when it starts with one
 * (Claude's summaries do), else its first sentence. The rest opens under it.
 */
export function thoughtTitle(text: string): { title: string; body: string | null } {
  const clean = text.trim();
  const heading = /^\s*(?:\*\*|__)(.+?)(?:\*\*|__)\s*(?:\n|$)/.exec(clean) ?? /^#{1,6}\s+(.+)\n/.exec(clean);
  if (heading) {
    const rest = clean.slice(heading[0].length).trim();
    return { title: oneLine(heading[1]!, 140), body: rest || null };
  }
  const flat = clean.replace(/\s+/g, ' ');
  const sentence = /^(.{12,}?[.!?…])(?:\s|$)/.exec(flat)?.[1] ?? flat;
  const title = oneLine(sentence, 140);
  return { title, body: flat.length > title.length + 1 ? clean : null };
}

export function traceRows(steps: readonly TraceStep[]): TraceRowView[] {
  return steps.flatMap((step): TraceRowView[] => {
    if (step.type === 'thought') {
      if (!step.text.trim()) return [];
      return [{ type: 'thought', key: step.key, ...thoughtTitle(step.text) }];
    }
    if (step.type === 'note') return [{ type: 'note', key: step.key, text: step.text }];
    const words = describeTool(step.name, step.input, step.summary, step.state === 'running');
    return [{ type: 'tool', key: step.key, icon: words.icon, title: words.title, detail: words.detail, more: words.more, mono: words.kind === 'command', state: step.state }];
  });
}

// ---------- A reply's text ----------

/**
 * Lines a coding agent's program prints into the reply ("Info: Remote index:
 * queued ensemblework/trellis for indexing"). They are not the agent's words:
 * they go to the trace.
 */
const SYSTEM_LINE = /^(?:Info|Debug):\s+/;

/**
 * Where an engine glued the next message onto a system line with nothing in
 * between ("…for indexingI'll read the docs"): a word all in lower case, then
 * a capitalised word that goes on as prose ("I'll", "Reading the…"). Names
 * with a capital inside them ("GitHub", "JavaScript", "iPhone") are not split.
 */
const GLUE_IN_LINE = /(^|[^A-Za-z])([a-z][a-z0-9]+)(?=(?:[A-Z][a-z]*['’](?:ll|m|ve|d|re|s)\b|[A-Z][a-z]+\s+[a-z]))/;

/** Takes the program's own lines out of a reply: the text without them, and the lines (without their prefix). */
export function splitSystemLines(text: string): { text: string; notes: string[] } {
  if (!/(?:^|\n)\s*(?:Info|Debug):/.test(text)) return { text, notes: [] };
  const notes: string[] = [];
  let fence = false;
  const kept: string[] = [];
  for (const line of text.split('\n')) {
    if (/^\s*(`{3,}|~{3,})/.test(line)) fence = !fence;
    const match = fence ? null : SYSTEM_LINE.exec(line.trimStart());
    if (!match) {
      kept.push(line);
      continue;
    }
    const body = line.trimStart().slice(match[0].length);
    const glue = GLUE_IN_LINE.exec(body);
    if (glue) {
      const at = glue.index + glue[1]!.length + glue[2]!.length;
      notes.push(body.slice(0, at).trim());
      kept.push(body.slice(at));
    } else {
      notes.push(body.trim());
    }
  }
  return { text: kept.join('\n').replace(/^\s*\n/, ''), notes: notes.filter(Boolean) };
}
