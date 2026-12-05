import type { Decision } from '@/api/hub/decisions';
import type { Ask, ThreadSummary, Turn, TurnFile, TurnResult, TurnRun } from '@/api/hub/threads';
import { isLive } from '@/api/hub/threads';

/**
 * Pure view logic for the Agents screens: Agents home's groups, a thread's
 * status words, the "Thought 4s" and "6 steps" rows of a turn, the files a
 * turn left, and an ask as the Allow card or a question. No React here, so
 * each piece is unit tested.
 */

// ---------- Status ----------

export type RowStatus = 'needs-you' | 'working' | 'done' | undefined;

/** The avatar dot: blue while it works, purple when it finished well. Failed and stopped turns have none. */
export function rowStatus(status: string | null | undefined): RowStatus {
  if (status === 'waiting_approval') return 'needs-you';
  if (isLive(status)) return 'working';
  if (status === 'succeeded') return 'done';
  return undefined;
}

const STATUS_WORDS: Record<string, string> = {
  queued: 'Waiting to start',
  claimed: 'Starting',
  running: 'Working',
  stopping: 'Stopping',
  waiting_approval: 'Waiting on you',
  blocked: 'Blocked',
  succeeded: 'Done',
  failed: 'Failed',
  cancelled: 'Stopped',
  interrupted: 'Interrupted',
};

export function statusWords(status: string | null | undefined): string {
  return (status && STATUS_WORDS[status]) || 'No turns yet';
}

/** "~/code/ensemble" → "ensemble"; no folder means a new folder in Ensemble's workspace. */
export function folderName(folder: string | null | undefined): string {
  if (!folder) return 'Workspace';
  const parts = folder.replace(/[\\/]+$/, '').split(/[\\/]/);
  return parts[parts.length - 1] || folder;
}

/** The line under a thread's title on Agents home: where it works and how it stands. */
export function rowSubtitle(thread: ThreadSummary): string {
  return `${folderName(thread.place.folder)} · ${statusWords(thread.last?.status)}`;
}

// ---------- Agents home ----------

export type NeedsYouItem = {
  decision: Decision;
  /** False when the answer needs more than one tap here (a confirmation, or the computer itself): the button opens the ask in Needs me. */
  inline: boolean;
  thread: ThreadSummary | null;
  engine: string;
  title: string;
  /** What is needed, in words: the row says it, not only the amber colour. */
  subtitle: string;
  action: 'Allow' | 'Reply';
};

function sentence(text: string): string {
  const trimmed = text.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : trimmed;
}

/** The command a permission ask wants to run, from its detail or its "Run `…`" title. */
export function askCommand(ask: Pick<Decision, 'title'> & { detail?: unknown }): string | null {
  const detail = (ask.detail && typeof ask.detail === 'object' ? ask.detail : {}) as { command?: unknown; input?: { command?: unknown; cmd?: unknown } };
  const value = detail.command ?? detail.input?.command ?? detail.input?.cmd;
  if (typeof value === 'string' && value.trim()) return value.trim();
  const match = /^Run `(.+)`$/s.exec(ask.title);
  return match ? match[1]! : null;
}

/** The options of a question ask, when the agent offered some. */
export function askOptions(ask: { detail?: unknown }): string[] {
  const detail = (ask.detail && typeof ask.detail === 'object' ? ask.detail : {}) as { options?: unknown };
  return Array.isArray(detail.options) ? detail.options.filter((item): item is string => typeof item === 'string') : [];
}

/** The agent's name as Needs me's `origin.agent` gives it ("Claude Code") → the engine id. */
const ENGINE_BY_LABEL: Record<string, string> = {
  'claude code': 'claude-code',
  codex: 'codex',
  cursor: 'cursor-agent',
  copilot: 'copilot-cli',
  'grok build': 'grok-cli',
  opencode: 'opencode',
  'gemini cli': 'gemini-cli',
};

/** Where a decision came from, when the server says (`origin` on `GET /api/decisions`). */
function originOf(decision: Decision): { agent: string | null; taskId: string | null; taskTitle: string | null } {
  const origin = (decision as { origin?: unknown }).origin;
  const row = (origin && typeof origin === 'object' ? origin : {}) as { agent?: unknown; task?: { id?: unknown; title?: unknown } | null };
  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);
  return { agent: text(row.agent), taskId: text(row.task?.id), taskTitle: text(row.task?.title) };
}

function needsYouItem(decision: Decision, threads: readonly ThreadSummary[]): NeedsYouItem {
  const origin = originOf(decision);
  const session = (decision as { sessionId?: unknown }).sessionId;
  // The thread it came from: by the run's task, by the asking turn, or (older servers) by a title that starts with the thread's.
  const byTask = origin.taskId ? threads.find((thread) => thread.id === origin.taskId) : undefined;
  const bySession = byTask ?? (typeof session === 'string' ? threads.find((thread) => thread.last?.id === session) : undefined);
  const byTitle = bySession ? undefined : threads.find((thread) => thread.title && decision.title.toLowerCase().startsWith(`${thread.title.toLowerCase()} `));
  const thread = bySession ?? byTitle ?? null;
  const question = decision.event === 'question';
  let subtitle: string;
  if (byTitle) subtitle = sentence(decision.title.slice(byTitle.title.length));
  else if (question) subtitle = decision.title;
  else if (askCommand(decision)) subtitle = 'Wants to run a command';
  else subtitle = `Wants to use ${decision.toolName ?? 'a tool'}`;
  const engine = thread?.last?.engine ?? (origin.agent ? ENGINE_BY_LABEL[origin.agent.toLowerCase()] : undefined) ?? decision.source;
  const rules = askRules({ detail: (decision as { detail?: unknown }).detail });
  return {
    decision,
    inline: !rules.confirm && !rules.approveOn,
    thread,
    engine,
    title: thread?.title ?? origin.taskTitle ?? (question ? 'Question' : decision.title),
    subtitle,
    action: question ? 'Reply' : 'Allow',
  };
}

export type HomeGroups = { needsYou: NeedsYouItem[]; pinned: ThreadSummary[]; active: ThreadSummary[] };

/**
 * Needs you (decisions the person can answer), Pinned (in the order pinned)
 * and Active (the rest, newest first). A thread shown under Needs you is not
 * repeated under Active. `query` filters every group by title.
 */
export function homeGroups(threads: readonly ThreadSummary[], decisions: readonly Decision[], pinnedIds: readonly string[], query = ''): HomeGroups {
  const q = query.trim().toLowerCase();
  const matches = (title: string) => !q || title.toLowerCase().includes(q);
  const roots = threads.filter((thread) => !thread.parentId);
  const needsYou = decisions.filter((decision) => decision.canAnswer).map((decision) => needsYouItem(decision, roots)).filter((item) => matches(item.title) || matches(item.subtitle));
  const waiting = new Set(needsYou.map((item) => item.thread?.id).filter(Boolean));
  const byId = new Map(roots.map((thread) => [thread.id, thread]));
  const pinned = pinnedIds.map((id) => byId.get(id)).filter((thread): thread is ThreadSummary => Boolean(thread) && matches(thread!.title));
  const pinnedSet = new Set(pinnedIds);
  const active = roots
    .filter((thread) => !pinnedSet.has(thread.id) && !waiting.has(thread.id) && matches(thread.title))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { needsYou, pinned, active };
}

// ---------- A turn's steps ----------

export type ToolKind = 'command' | 'edit' | 'read' | 'search' | 'web' | 'other';

/** What a tool call does, whichever agent made it (as the web's `toolKind`, narrowed to what the phone counts). */
export function toolKind(name: string): ToolKind {
  const n = name.toLowerCase().replace(/^mcp__[^_]+__/, '');
  if (/^(bash|shell|execute|commandexecution|command|exec|run_?command|terminal|powershell)/.test(n)) return 'command';
  if (/(websearch|webfetch|web_search|web_fetch|^fetch|browser|^web)/.test(n)) return 'web';
  if (/(edit|write|filechange|patch|^create|^delete|^move|rename|str_replace|notebook)/.test(n)) return 'edit';
  if (/^(read|view|ls$|cat$|open|list)/.test(n)) return 'read';
  if (/(grep|glob|search|find|^rg$)/.test(n)) return 'search';
  return 'other';
}

type ToolCall = { name: string; args: string; summary: string; ok: boolean | null };

function callsOf(toolCalls: unknown): ToolCall[] {
  if (!Array.isArray(toolCalls)) return [];
  return toolCalls
    .filter((call): call is Record<string, unknown> => Boolean(call) && typeof call === 'object')
    .map((call) => ({
      name: typeof call.name === 'string' && call.name ? call.name : 'tool',
      args: typeof call.args === 'string' ? call.args : call.args ? JSON.stringify(call.args) : '',
      summary: typeof call.summary === 'string' ? call.summary : '',
      ok: typeof call.ok === 'boolean' ? call.ok : null,
    }));
}

const PATH_KEYS = ['file_path', 'filePath', 'path', 'target_file', 'notebook_path', 'filename', 'file', 'pattern', 'query', 'command', 'cmd', 'url'];

/** The thing a call worked on: a path, a pattern, a command. */
function callDetail(call: ToolCall): string {
  try {
    const input = JSON.parse(call.args) as Record<string, unknown>;
    for (const key of PATH_KEYS) {
      const value = input?.[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
  } catch {
    // Not JSON: fall back to the summary.
  }
  return call.summary || call.name;
}

const VERB: Record<ToolKind, string> = { read: 'Reading', search: 'Searching', edit: 'Editing', command: 'Running', web: 'Reading', other: 'Using' };
const DONE: Record<ToolKind, string> = { read: 'Read', search: 'Searched', edit: 'Edited', command: 'Ran', web: 'Read', other: 'Used' };

export type TurnSteps = {
  /** "Thought 4s" and what it thought, when the agent reported thinking. */
  thought: { seconds: number; text: string } | null;
  /** Finished tool calls. */
  count: number;
  /** "Read 5 files · Searched 2 · Edited 3 · Ran 1". */
  detail: string;
  /** The call still running, as "Reading docs/16_CODE_TAB.md". */
  current: string | null;
  /** Each call as a line, for the expanded list. */
  lines: { key: string; text: string; ok: boolean | null }[];
  /** What the agent has said so far (the last message or result). */
  reply: string;
};

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

/** A turn's steps as the thread shows them. */
export function turnSteps(run: Pick<TurnRun, 'steps'> | null | undefined, live: boolean): TurnSteps {
  const steps = run?.steps ?? [];
  let thoughtMs = 0;
  const thoughts: string[] = [];
  const calls: (ToolCall & { key: string; running: boolean })[] = [];
  let reply = '';
  for (const step of steps) {
    if (step.reasoning) thoughts.push(step.reasoning);
    if (step.title === 'Thinking') {
      if (!step.reasoning && step.output) thoughts.push(step.output);
      const from = step.startedAt ? Date.parse(step.startedAt) : NaN;
      const to = step.endedAt ? Date.parse(step.endedAt) : NaN;
      if (Number.isFinite(from) && Number.isFinite(to)) thoughtMs += Math.max(0, to - from);
    }
    const stepCalls = callsOf(step.toolCalls);
    stepCalls.forEach((call, index) => calls.push({ ...call, key: `${step.id}:${index}`, running: live && step.status === 'running' && call.ok === null }));
    if ((step.title === 'Message' || step.title === 'Result' || step.title === 'Answer') && step.output?.trim()) reply = step.output;
  }
  const counts: Record<ToolKind, number> = { read: 0, search: 0, edit: 0, command: 0, web: 0, other: 0 };
  for (const call of calls) counts[toolKind(call.name)] += 1;
  const parts = [
    counts.read ? `Read ${plural(counts.read, 'file', 'files')}` : '',
    counts.search ? `Searched ${counts.search}` : '',
    counts.edit ? `Edited ${plural(counts.edit, 'file', 'files')}` : '',
    counts.command ? `Ran ${plural(counts.command, 'command', 'commands')}` : '',
    counts.web ? `Read ${plural(counts.web, 'page', 'pages')}` : '',
  ].filter(Boolean);
  const running = calls.find((call) => call.running);
  return {
    thought: thoughts.length || thoughtMs ? { seconds: Math.max(1, Math.round(thoughtMs / 1000)), text: thoughts.join('\n\n') } : null,
    count: calls.filter((call) => !call.running).length,
    detail: parts.join(' · '),
    current: running ? `${VERB[toolKind(running.name)]} ${callDetail(running)}` : null,
    lines: calls.map((call) => ({ key: call.key, text: `${(call.running ? VERB : DONE)[toolKind(call.name)]} ${callDetail(call)}`, ok: call.running ? null : call.ok })),
    reply,
  };
}

/** The person's own words in a turn: the message without the mentions the app wrote after it for the agent. */
export function askedText(instructions: string): string {
  const attached = instructions.indexOf('\n\n(Attached from Ensemble:');
  const sent = attached < 0 ? instructions : instructions.slice(0, attached);
  const at = sent.indexOf('\n\n(Mentioned in Ensemble:');
  return (at < 0 ? sent : sent.slice(0, at)).trim();
}

// ---------- What a finished turn left ----------

const TEXT_VIEW = /\.(md|markdown|txt|ts|tsx|js|jsx|mjs|cjs|json|py|rb|go|rs|swift|kt|java|c|h|cpp|cs|css|scss|html|sql|yaml|yml|toml|sh|ini|xml)$/i;
const IMAGE = /\.(png|jpe?g|gif|webp|heic|svg)$/i;

export type Artifact = { path: string; name: string; meta: string; open: 'view' | 'share' | 'none'; kind: 'file' | 'pdf' };

/** "MD · 2.2 KB" from a file's extension and its line count (the size is not sent, so lines stand in). */
function artifactMeta(file: TurnFile): string {
  const name = file.path.split('/').pop() ?? file.path;
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot + 1).toUpperCase() : 'FILE';
  if (file.binary || !file.stored) return `${ext} · on the computer`;
  return `${ext} · ${plural(file.added || 1, 'line', 'lines')}`;
}

/**
 * The files a turn left beside its changes (notes, scripts, screenshots):
 * the turn's files that are not among the changes Changes review shows.
 * Markdown and code open in the view-only sheet; other stored text goes to
 * the share sheet; anything only on the computer shows its name only.
 */
export function turnArtifacts(changed: readonly { path: string }[], files: readonly TurnFile[]): { chips: Artifact[]; images: TurnFile[] } {
  const inChanges = new Set(changed.map((file) => file.path));
  const extra = files.filter((file) => !inChanges.has(file.path) && file.status !== 'deleted');
  const images = extra.filter((file) => IMAGE.test(file.path));
  const chips = extra
    .filter((file) => !IMAGE.test(file.path))
    .map((file): Artifact => {
      const name = file.path.split('/').pop() ?? file.path;
      const available = Boolean(file.stored) && !file.binary;
      return {
        path: file.path,
        name,
        meta: artifactMeta(file),
        open: !available ? 'none' : TEXT_VIEW.test(name) ? 'view' : 'share',
        kind: /\.pdf$/i.test(name) ? 'pdf' : 'file',
      };
    });
  return { chips, images };
}

/** The folder the images sit in, as the stack's caption ("Screenshots"), else "Images". */
export function imagesCaption(images: readonly TurnFile[]): string {
  const folders = new Set(images.map((file) => file.path.split('/').slice(-2, -1)[0] ?? ''));
  const [only] = [...folders];
  return folders.size === 1 && only ? sentence(only.replace(/[-_]+/g, ' ')) : 'Images';
}

function results(turn: Pick<Turn, 'results'>): TurnResult[] {
  return turn.results.filter((row): row is TurnResult => Boolean(row) && typeof row === 'object' && typeof (row as { kind?: unknown }).kind === 'string');
}

/** The pull request the turn opened, from its results or its completion. */
export function pullRequestUrl(turn: Pick<Turn, 'results' | 'completion'>): string | null {
  const pr = results(turn).find((row) => row.kind === 'pr' && row.url);
  return pr?.url ?? turn.completion?.pr?.url ?? null;
}

/** "CI success on dca4b19": the run's checks and the commit they ran on. */
export function checksLine(turn: Pick<Turn, 'results' | 'completion'>): string | null {
  const checks = turn.completion?.checks;
  if (!checks?.state || checks.state === 'none' || checks.state === 'skipped') return null;
  const sha = results(turn).find((row) => row.kind === 'commit' && row.sha)?.sha?.slice(0, 7);
  const word = checks.state === 'passed' ? 'success' : checks.state === 'failed' ? 'failed' : checks.state;
  return sha ? `CI ${word} on ${sha}` : `CI ${word}`;
}

// ---------- Asks ----------

/**
 * What the server lets the phone do with an ask (`routes/decisions.ts`): a
 * push or a high-risk request from a paired computer is approved on that
 * computer only; one marked `confirm` needs a second "yes" (`confirmed`); a
 * computer's ask is answered once (or for the run, on a newer computer).
 */
export function askRules(ask: { detail?: unknown }): { confirm: boolean; approveOn: string | null; fromComputer: boolean } {
  const detail = (ask.detail && typeof ask.detail === 'object' ? ask.detail : {}) as { confirm?: unknown; tier?: unknown; deviceId?: unknown; deviceName?: unknown };
  const fromComputer = typeof detail.deviceId === 'string' && detail.deviceId.length > 0;
  const highRisk = detail.tier === 'run_branch_push' || detail.tier === 'high_risk';
  const name = typeof detail.deviceName === 'string' && detail.deviceName.trim() ? detail.deviceName.trim() : 'your computer';
  return { confirm: detail.confirm === true, approveOn: fromComputer && highRisk ? name : null, fromComputer };
}

export type AskView =
  | { kind: 'permission'; ask: Ask; command: string; cwd: string | null; confirm: boolean; approveOn: string | null }
  | { kind: 'question'; ask: Ask; question: string; options: string[]; approveOn: string | null };

export function askView(ask: Ask): AskView {
  const rules = askRules(ask);
  if (ask.event === 'question') return { kind: 'question', ask, question: ask.title, options: askOptions(ask), approveOn: rules.approveOn };
  return { kind: 'permission', ask, command: askCommand(ask) ?? ask.title, cwd: ask.cwd, confirm: rules.confirm, approveOn: rules.approveOn };
}

// ---------- A turn's reply ----------

const LOWER = 'a-z\u00df-\u00ff';
const UPPER = 'A-Z\u00c0-\u00de';
/**
 * A full stop (or ? or !) that runs straight into a capitalised word: "…and
 * tests.I have…". The word before it starts lower case, has two or more
 * letters and follows a space or the start of the line (not a dot or a slash:
 * `com.example`); the capitalised word ends at a space or punctuation (not
 * `MyClass`). So "e.g.The", "U.S.A", "React.Component" and "com.example.MyClass"
 * are left alone.
 */
const GLUE = new RegExp(
  `(^|[\\s([{"'\u201c\u2018*_>\u2014-])([${LOWER}0-9][${LOWER}${UPPER}0-9]+[)\\]"'\u2019\u201d*_]*[.!?\u2026]+[)\\]"'\u2019\u201d*_]*)(?=[${UPPER}][${LOWER}'\u2019]*(?:[\\s,;:!?\u2026"'\u201d)\\]]|$))`,
  'g',
);
/** Inline code, whole links and images, autolinks, addresses and emails: never split inside them. Bounded, so long text stays fast. */
const PROTECTED = /(`+[^`\n]{0,500}`+|!?\[[^\]\n]{0,300}\]\([^)\s]{0,500}\)|<[^>\s]{1,300}>|\bhttps?:\/\/\S+|\bensemble:\/\/\S+|\bwww\.\S+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/;

/**
 * Some agents send their reply as several messages (between tool calls), and
 * their engine on the computer joins them end to end with no space:
 * "…entry points and tests.I have the high-level map…". Each such join
 * becomes a new paragraph. Code (fenced, indented or inline), links, emails
 * and any line with a pipe (a table row) are left as they are.
 */
export function separateGluedMessages(text: string): string {
  let fence: string | null = null;
  return text
    .split('\n')
    .map((line) => {
      const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1] ?? null;
      if (fence) {
        if (marker && marker[0] === fence[0] && marker.length >= fence.length) fence = null;
        return line;
      }
      if (marker) {
        fence = marker;
        return line;
      }
      if (line.includes('|') || /^( {4}|\t)/.test(line)) return line;
      return line
        .split(PROTECTED)
        .map((part, index) => (index % 2 === 1 ? part : part.replace(GLUE, '$1$2\n\n')))
        .join('');
    })
    .join('\n');
}

/** "12s", "3m 5s", "1h 4m": how long a turn worked. */
export function durationWords(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return seconds % 60 ? `${minutes}m ${seconds % 60}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
}

/** "Worked for 3m 5s · 12 tool calls" over a finished turn's reply; null when there is nothing to say. */
export function workedLine(turn: Pick<Turn, 'startedAt' | 'finishedAt' | 'toolCalls'>): string | null {
  const from = turn.startedAt ? Date.parse(turn.startedAt) : NaN;
  const to = turn.finishedAt ? Date.parse(turn.finishedAt) : NaN;
  const took = Number.isFinite(from) && Number.isFinite(to) && to >= from ? `Worked for ${durationWords(to - from)}` : null;
  const calls = turn.toolCalls ? plural(turn.toolCalls, 'tool call', 'tool calls') : null;
  if (!took && !calls) return null;
  return [took ?? 'Worked', calls].filter(Boolean).join(' · ');
}

// ---------- A thread as chat rows ----------

export type ChatItem =
  | { type: 'me'; key: string; text: string; pending: boolean }
  | { type: 'thought'; key: string; seconds: number; text: string }
  | { type: 'steps'; key: string; steps: TurnSteps }
  | { type: 'worked'; key: string; text: string; runId: string | null }
  | { type: 'reply'; key: string; text: string; streaming: boolean }
  | { type: 'note'; key: string; text: string; tone: 'muted' | 'error' }
  | { type: 'artifacts'; key: string; chips: Artifact[]; images: TurnFile[]; engine: string | null; jobId: string }
  | { type: 'changes'; key: string; count: number; added: number; removed: number; prUrl: string | null; turnId: string }
  | { type: 'ci'; key: string; text: string }
  | { type: 'ask'; key: string; view: AskView };

/** Whether a run has reported anything to show yet. */
function hasSteps(run: Pick<TurnRun, 'steps'>): boolean {
  return run.steps.length > 0;
}

/** The turn whose changes Changes review opens: the latest one that changed files on a computer. */
export function reviewTurn(turns: readonly Turn[]): Turn | null {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index]!;
    if (turn.files.length && (turn.deviceReviewId || turn.reviewId)) return turn;
  }
  return null;
}

/**
 * Every row of the Chat tab, oldest first. While the latest turn works it
 * also shows its thinking and steps (read from its run); other turns show
 * what was asked and the answer. After the turn with changes: its files, the Changes card
 * and the checks line. The thread's asks come last, above the composer.
 */
export function chatItems(detail: { turns: readonly Turn[]; asks: readonly Ask[] }, run: Pick<TurnRun, 'steps'> | null | undefined, files: readonly TurnFile[] | undefined): ChatItem[] {
  const items: ChatItem[] = [];
  const last = detail.turns.at(-1);
  const withChanges = reviewTurn(detail.turns);
  for (const turn of detail.turns) {
    const live = isLive(turn.status);
    const latest = turn === last;
    items.push({ type: 'me', key: `${turn.id}:me`, text: askedText(turn.instructions), pending: turn.id.startsWith('local-') });
    let reply = separateGluedMessages(turn.summary?.trim() ?? '');
    // A finished turn: how long it worked and how many tools it used, opening its steps.
    const worked = live ? null : workedLine(turn);
    if (worked && (turn.runId || turn.toolCalls)) items.push({ type: 'worked', key: `${turn.id}:worked`, text: worked, runId: turn.runId ?? null });
    // Thinking and steps show while the turn works, as in the live mockup; a finished turn keeps its answer.
    if (latest && live && run) {
      const steps = turnSteps(run, live);
      if (steps.thought) items.push({ type: 'thought', key: `${turn.id}:thought`, seconds: steps.thought.seconds, text: steps.thought.text });
      if (steps.count || steps.current) items.push({ type: 'steps', key: `${turn.id}:steps`, steps });
      if (!reply && steps.reply) reply = separateGluedMessages(steps.reply.trim());
    }
    if (reply) items.push({ type: 'reply', key: `${turn.id}:reply`, text: reply, streaming: live });
    else if (live && !(latest && run && hasSteps(run))) items.push({ type: 'note', key: `${turn.id}:status`, text: turn.progress ?? statusWords(turn.status), tone: 'muted' });
    if (turn.status === 'failed' || turn.status === 'interrupted' || turn.status === 'blocked') {
      items.push({ type: 'note', key: `${turn.id}:error`, text: turn.error ? `${statusWords(turn.status)}: ${turn.error}` : statusWords(turn.status), tone: 'error' });
    } else if (turn.status === 'cancelled') {
      items.push({ type: 'note', key: `${turn.id}:stopped`, text: 'Stopped. What it did so far is kept.', tone: 'muted' });
    }
    if (turn === withChanges) {
      const art = files ? turnArtifacts(turn.files, files) : { chips: [], images: [] };
      if (art.chips.length || art.images.length) items.push({ type: 'artifacts', key: `${turn.id}:files`, chips: art.chips, images: art.images, engine: turn.provider, jobId: turn.id });
      const added = turn.files.reduce((sum, file) => sum + file.added, 0);
      const removed = turn.files.reduce((sum, file) => sum + file.removed, 0);
      items.push({ type: 'changes', key: `${turn.id}:changes`, count: turn.files.length, added, removed, prUrl: pullRequestUrl(turn), turnId: turn.id });
      const ci = checksLine(turn);
      if (ci) items.push({ type: 'ci', key: `${turn.id}:ci`, text: ci });
    }
  }
  for (const ask of detail.asks) if (ask.canAnswer) items.push({ type: 'ask', key: `ask:${ask.id}`, view: askView(ask) });
  return items;
}
