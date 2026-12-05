import type { AgentKind } from '@/components/avatar';

import type { Decision } from './decisions';

/**
 * A Needs me request as the phone draws and answers it. Pure, so the rules the
 * server enforces (routes/decisions.ts `applyAnswer`) are tested here:
 *
 * - A paired computer's request (`detail.deviceId`) is answered once only, never
 *   "for this session", and a permission there takes no note. A `run_branch_push`
 *   or `high_risk` one is approved on that computer only. `confirm` means
 *   pressing Allow is the confirmation (`confirmed: true`).
 * - A run Ensemble started (`source: ensemble`): a push is allowed once; a folder
 *   outside the run's is allowed for the run (`session`), never once or always.
 * - Another editor's request (Claude Code, Codex…) may be allowed for its session
 *   only when it says which session asked.
 * - A question is answered with one of its options or, unless it says
 *   `allowCustom: false` (a computer's: unless `allowCustom: true`), a typed reply.
 */

export type DecisionKind = 'approval' | 'reply';

export type DecisionView = {
  id: string;
  kind: DecisionKind;
  /** Someone else in a shared space answers it. */
  observeOnly: boolean;
  /** Monogram for the avatar; null draws a generic one. */
  agent: AgentKind | null;
  agentName: string;
  /** Card title: the thread it came from, else the request itself. */
  headline: string;
  /** `Claude Code · ensemble · 2m` without the time; the screen adds it. */
  metaParts: string[];
  /** "Wants to run a command", or the question. */
  ask: string;
  tool: string;
  command: string | null;
  /** The tool's input as labelled lines, when there is no command. */
  fields: { label: string; value: string }[];
  options: string[];
  multiSelect: boolean;
  /** A typed reply is accepted. */
  typed: boolean;
  /** A question with no options and no typed reply: answered Yes or No. */
  yesNo: boolean;
  /** The scope Allow sends. */
  allowScope: 'once' | 'session';
  /** "Allow", or "Allow for this run" when Allow is for the run (a folder outside it). */
  allowLabel: string;
  /** "Allow for this session" is offered. */
  sessionAllow: boolean;
  /** Send `confirmed: true` with Allow. */
  confirm: boolean;
  /** Approved only on the computer: no buttons, this line instead. */
  onComputer: string | null;
  folder: string | null;
  /** The full working folder, when the person may see it. */
  path: string | null;
  computer: string | null;
  /**
   * The Agents thread the run may belong to: a team role's lead thread, else the run's task.
   * A run started from a board task has no thread: check it with `useThreadExists` before linking.
   */
  threadId: string | null;
  requestedAt: string;
  expiresAt: string;
};

const SOURCES: Record<string, { name: string; agent: AgentKind | null }> = {
  claude: { name: 'Claude Code', agent: 'claude-code' },
  codex: { name: 'Codex', agent: 'codex' },
  cursor: { name: 'Cursor', agent: 'cursor' },
  copilot: { name: 'Copilot', agent: 'copilot' },
};

/** The agent a run names (an engine id, or `ENGINE_LABELS` on the server), drawn as its logo. */
export function agentKindOf(label: string | null | undefined): AgentKind | null {
  const name = (label ?? '').toLowerCase();
  if (name.includes('claude')) return 'claude-code';
  if (name.includes('codex') || name.includes('chatgpt') || name.includes('openai')) return 'codex';
  if (name.includes('cursor')) return 'cursor';
  if (name.includes('copilot')) return 'copilot';
  if (name.includes('gemini')) return 'gemini';
  if (name.includes('antigravity')) return 'antigravity';
  if (name.includes('grok')) return 'grok';
  if (name.includes('opencode')) return 'opencode';
  if (name.includes('qwen')) return 'qwen-code';
  if (name.includes('kimi')) return 'kimi-code';
  if (name.includes('mistral')) return 'mistral-vibe';
  if (name.includes('ensemble')) return 'ensemble';
  return null;
}

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.length > 0) : []);

const VERBS: Record<string, string> = {
  outside: 'work in a folder outside its own',
  'outside-read': 'read a folder outside its own',
  'git push': 'push its changes',
  'git commit': 'commit its changes',
  git: 'run git',
  gh: 'use GitHub',
  bash: 'run a command',
  shell: 'run a command',
  'bash (outside the sandbox)': 'run a command outside the sandbox',
  run_in_terminal: 'run a command',
  runinterminal: 'run a command',
  'merge pull request': 'merge a pull request',
  desktop_app: 'use an app on your computer',
  edit: 'edit a file',
  multiedit: 'edit a file',
  write: 'write a file',
  read: 'read a file',
  notebookedit: 'edit a notebook',
  webfetch: 'open a web page',
  websearch: 'search the web',
  glob: 'look for files',
  grep: 'search files',
  ls: 'list a folder',
  task: 'start a helper agent',
  apply_patch: 'change files',
  todowrite: 'update its to-do list',
};

const SERVERS: Record<string, string> = { github: 'GitHub', gitlab: 'GitLab', linear: 'Linear', notion: 'Notion', slack: 'Slack', jira: 'Jira', figma: 'Figma', gmail: 'Gmail' };

function words(name: string): string {
  return name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word.toLowerCase())
    .join(' ');
}

/** What a request asks to do, as the end of "Wants to …" (as the web's `toolVerb`). */
export function toolVerb(toolName: string | null | undefined): string {
  const name = (toolName ?? '').trim();
  if (!name) return 'use a tool';
  const known = VERBS[name.toLowerCase()];
  if (known) return known;
  const program = /^program:(.+)$/.exec(name);
  if (program) return `run ${program[1]!.trim()}`;
  const pair = /^mcp__([^_]+(?:_[^_]+)*?)__(.+)$/i.exec(name);
  const named = /^MCP:\s*(.+)$/i.exec(name);
  if (pair || named) {
    const server = pair ? (SERVERS[pair[1]!.toLowerCase()] ?? words(pair[1]!)) : null;
    const tool = pair ? pair[2]! : named![1]!;
    return `${words(tool)}${server ? ` in ${server}` : ''}`;
  }
  return `use ${words(name)}`;
}

function sentence(verb: string): string {
  return verb.charAt(0).toUpperCase() + verb.slice(1);
}

const LABELS: Record<string, string> = {
  repo: 'Repository',
  repository: 'Repository',
  to: 'To',
  subject: 'Subject',
  title: 'Title',
  channel: 'Channel',
  url: 'Link',
  file_path: 'File',
  filePath: 'File',
  path: 'File',
  target_file: 'File',
  command: 'Command',
  description: 'Description',
  pattern: 'Pattern',
  query: 'Search',
  content: 'Content',
};

function fieldLabel(key: string): string {
  if (LABELS[key]) return LABELS[key]!;
  const label = words(key);
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : key;
}

function fieldValue(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'number') return String(raw);
  if (typeof raw === 'boolean') return raw ? 'Yes' : 'No';
  return JSON.stringify(raw);
}

/** A tool's input as labelled lines (the web's `inputFields`), at most eight. */
export function inputFields(input: unknown): { label: string; value: string }[] {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return [];
  return Object.entries(input as Record<string, unknown>)
    .map(([key, value]) => ({ label: fieldLabel(key), value: fieldValue(value) }))
    .filter((field): field is { label: string; value: string } => field.value !== null)
    .slice(0, 8);
}

/** The last part of a path, as the card's folder. */
export function folderName(path: string | null | undefined): string | null {
  const parts = (path ?? '').replace(/[\\/]+$/, '').split(/[\\/]/);
  return text(parts.at(-1));
}

export function decisionView(decision: Decision): DecisionView {
  const detail = decision.detail ?? {};
  const origin = decision.origin ?? null;
  const question = decision.event === 'question';
  const device = text(detail.deviceId) !== null;
  const ensemble = decision.source === 'ensemble';
  const known = SOURCES[decision.source];
  const agentName = ensemble ? (origin?.agent ?? (device ? (text(detail.deviceName) ?? 'Your computer') : 'Ensemble agent')) : (known?.name ?? 'An agent');
  const agent = ensemble ? agentKindOf(origin?.agent) : (known?.agent ?? null);
  const tool = toolVerb(decision.toolName);
  const toolName = (decision.toolName ?? '').toLowerCase();
  const push = toolName === 'git push';
  const outside = toolName === 'outside' || toolName === 'outside-read';
  const tier = text(detail.tier);
  const onComputer = device && (tier === 'run_branch_push' || tier === 'high_risk') ? `Approve this on ${text(detail.deviceName) ?? 'your computer'}.` : null;
  const allowCustom = detail.allowCustom;
  const command = text(detail.command);
  const folder = origin?.folder ?? folderName(decision.cwd);
  const computer = origin?.computer ?? text(detail.deviceName);
  const options = strings(detail.options);
  const typed = question && (device ? allowCustom === true : allowCustom !== false);
  const headline = text(origin?.task?.title) ?? text(detail.taskTitle) ?? (question ? agentName : decision.title);
  return {
    id: decision.id,
    kind: question ? 'reply' : 'approval',
    observeOnly: decision.canAnswer === false,
    agent,
    agentName,
    headline,
    metaParts: [agentName === headline ? null : agentName, folder].filter((part): part is string => Boolean(part)),
    ask: question ? decision.title : `Wants to ${tool}`,
    tool: sentence(tool),
    command: question ? null : command,
    fields: question || command ? [] : inputFields(detail.input),
    options,
    multiSelect: !device && detail.multiSelect === true,
    typed,
    yesNo: question && !onComputer && options.length === 0 && !typed,
    allowScope: ensemble && !device && outside ? 'session' : 'once',
    allowLabel: ensemble && !device && outside ? 'Allow for this run' : 'Allow',
    sessionAllow: !question && !device && !onComputer && (ensemble ? !push && !outside : Boolean(decision.sessionId)),
    confirm: device && detail.confirm === true,
    onComputer,
    folder,
    path: text(decision.cwd),
    computer,
    threadId: ensemble ? (origin?.lead?.id ?? origin?.task?.id ?? null) : null,
    requestedAt: decision.requestedAt,
    expiresAt: decision.expiresAt,
  };
}

/** "23 h", "40 min", "2 d": how long until a request closes by itself. Null once past. */
export function timeLeft(expiresAt: string, now: Date = new Date()): string | null {
  const ms = Date.parse(expiresAt) - now.getTime();
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const minutes = Math.ceil(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h`;
  return `${Math.round(hours / 24)} d`;
}
