import type { Decision } from '@/api/hub/decisions';
import { COMPUTER_TOOLS } from '@/api/hub/decisions-view';
import type { Ask, ChangedFile, RunStep, ThreadSummary, Turn, TurnFile, TurnResult, TurnRun } from '@/api/hub/threads';
import { isLive } from '@/api/hub/threads';
import { durationWords, splitSystemLines, traceLabel, type TraceLabel, type TraceStep } from '@/components/trace-model';
import { folderKey } from '@/utils/folder-key';

export { durationWords };

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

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

/**
 * The line under a thread's title on Agents home: how it stands, and where it
 * works when its group does not say (Pinned).
 */
export function rowSubtitle(thread: ThreadSummary, withPlace = true): string {
  // A role's thread of a team says which role it works as.
  if (thread.role) return `${thread.role.name} · ${statusWords(thread.last?.status)}`;
  const where = thread.project?.name ?? folderName(thread.place.folder);
  return withPlace ? `${where} · ${statusWords(thread.last?.status)}` : statusWords(thread.last?.status);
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

/** A node's question about its owner's computer: Node's, not a coding agent's (Agents home is the web Code tab's). */
export function nodeOwnAsk(decision: Pick<Decision, 'toolName'>): boolean {
  return decision.toolName === COMPUTER_TOOLS;
}

/** A thread and the threads its agent started under it (a team's members, `parentId`), oldest first. */
export type ThreadNode = { thread: ThreadSummary; children: ThreadSummary[] };

/** A group of Agents home, as the web's Code tab groups threads: a project, a folder, or no folder. */
export type ThreadGroup = { key: string; kind: 'project' | 'folder' | 'none'; title: string; detail: string | null; nodes: ThreadNode[] };

export type HomeFilter = 'all' | 'working' | 'unread';

export type HomeGroups = { needsYou: NeedsYouItem[]; pinned: ThreadNode[]; groups: ThreadGroup[] };

/** How many threads a group shows before "Show N more" (as the web). */
export const GROUP_PREVIEW = 8;

const newest = (a: { updatedAt: string }, b: { updatedAt: string }) => b.updatedAt.localeCompare(a.updatedAt);

/**
 * Agents home's groups, in the web Code tab's order: Needs you (decisions
 * the person can answer, from coding agents: a node's own computer question
 * is the node's, answered in its Node chat or Needs me), Pinned (in the order pinned), then each project,
 * each folder (by its repository's name) and "No folder", the group with the
 * latest work first and its threads newest first. A thread its agent started
 * sits under the one that started it. A thread under Needs you is not repeated.
 * `query` keeps threads whose title (or a sub-thread's) has it; `filter` keeps
 * working threads, or unread ones (`unread` says which).
 */
export function homeGroups(
  threads: readonly ThreadSummary[],
  decisions: readonly Decision[],
  pinnedIds: readonly string[],
  query = '',
  options: { filter?: HomeFilter; unread?: (thread: ThreadSummary) => boolean } = {},
): HomeGroups {
  const q = query.trim().toLowerCase();
  const matches = (title: string) => !q || title.toLowerCase().includes(q);
  const ids = new Set(threads.map((thread) => thread.id));
  // A thread whose parent is not in the list (deleted, another computer) stands on its own.
  const roots = threads.filter((thread) => !thread.parentId || !ids.has(thread.parentId));
  const childrenOf = new Map<string, ThreadSummary[]>();
  for (const thread of threads) {
    if (!thread.parentId || !ids.has(thread.parentId)) continue;
    childrenOf.set(thread.parentId, [...(childrenOf.get(thread.parentId) ?? []), thread]);
  }
  const node = (thread: ThreadSummary): ThreadNode => ({ thread, children: (childrenOf.get(thread.id) ?? []).slice().sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)) });
  const filter = options.filter ?? 'all';
  const keep = (item: ThreadNode) => {
    const all = [item.thread, ...item.children];
    if (q && !all.some((thread) => matches(thread.title))) return false;
    if (filter === 'working') return all.some((thread) => isLive(thread.last?.status));
    if (filter === 'unread') return Boolean(options.unread?.(item.thread));
    return true;
  };

  const needsYou =
    filter === 'all'
      ? decisions
          .filter((decision) => decision.canAnswer && !nodeOwnAsk(decision))
          .map((decision) => needsYouItem(decision, roots))
          .filter((item) => matches(item.title) || matches(item.subtitle))
      : [];
  const waiting = new Set(needsYou.map((item) => item.thread?.id).filter(Boolean));
  const byId = new Map(roots.map((thread) => [thread.id, thread]));
  const pinned = pinnedIds.flatMap((id) => (byId.has(id) ? [node(byId.get(id)!)] : [])).filter(keep);
  const pinnedSet = new Set(pinnedIds);

  const groups = new Map<string, ThreadGroup>();
  for (const thread of roots) {
    if (pinnedSet.has(thread.id) || waiting.has(thread.id)) continue;
    const item = node(thread);
    if (!keep(item)) continue;
    const { project, place } = thread;
    const key = project ? `project:${project.id}` : place.folder ? `folder:${place.deviceId ?? ''}:${folderKey(place.folder)}` : 'none';
    const group = groups.get(key) ?? {
      key,
      kind: project ? 'project' : place.folder ? 'folder' : 'none',
      title: project ? project.name : place.folder ? folderName(place.folder) : 'No folder',
      detail: project ? null : place.folder,
      nodes: [],
    };
    group.nodes.push(item);
    groups.set(key, group);
  }
  const latest = (group: ThreadGroup) => group.nodes.reduce((at, item) => (item.thread.updatedAt > at ? item.thread.updatedAt : at), '');
  const order: Record<ThreadGroup['kind'], number> = { project: 0, folder: 1, none: 2 };
  const sorted = [...groups.values()]
    .map((group) => ({ ...group, nodes: group.nodes.sort((a, b) => newest(a.thread, b.thread)) }))
    .sort((a, b) => order[a.kind] - order[b.kind] || latest(b).localeCompare(latest(a)));
  return { needsYou, pinned, groups: sorted };
}

/** "Deleted 2 days ago · 5 days left" before it goes for good, for a thread in the Bin. */
export function binWords(thread: Pick<ThreadSummary, 'deletedAt' | 'purgeAt'>, now = Date.now()): string {
  const days = (iso: string | null | undefined) => (iso ? Math.round((Date.parse(iso) - now) / 86_400_000) : null);
  const ago = days(thread.deletedAt);
  const left = days(thread.purgeAt);
  const deleted = ago === null ? 'Deleted' : ago >= 0 ? 'Deleted today' : `Deleted ${plural(-ago, 'day', 'days')} ago`;
  const goes = left === null ? null : left <= 0 ? 'last day' : `${plural(left, 'day', 'days')} left`;
  return [deleted, goes].filter(Boolean).join(' · ');
}

// ---------- A turn's steps, as a trace ----------

type ToolCall = { name: string; args: unknown; summary: string | null; ok: boolean | null };

function callsOf(toolCalls: unknown): ToolCall[] {
  if (!Array.isArray(toolCalls)) return [];
  return toolCalls
    .filter((call): call is Record<string, unknown> => Boolean(call) && typeof call === 'object')
    .map((call) => ({
      name: typeof call.name === 'string' && call.name ? call.name : 'tool',
      args: call.args ?? call.input ?? null,
      summary: typeof call.summary === 'string' && call.summary.trim() ? call.summary : null,
      ok: typeof call.ok === 'boolean' ? call.ok : null,
    }));
}

const MESSAGE_TITLES = new Set(['Message', 'Result', 'Answer']);

function stepMs(step: Pick<RunStep, 'startedAt' | 'endedAt'>): number | null {
  const from = step.startedAt ? Date.parse(step.startedAt) : NaN;
  const to = step.endedAt ? Date.parse(step.endedAt) : NaN;
  return Number.isFinite(from) && Number.isFinite(to) ? Math.max(0, to - from) : null;
}

/** Text with no spaces or Markdown marks, to tell whether two messages say the same thing. */
function squash(text: string): string {
  return text.replace(/[\s*_`#>|-]+/g, '').toLowerCase();
}

/** A reply as the thread shows it: the program's own lines out, glued messages apart. */
export function cleanReply(text: string): { text: string; notes: string[] } {
  const { text: kept, notes } = splitSystemLines(text);
  return { text: separateGluedMessages(kept).trim(), notes };
}

export type RunSegment = { type: 'trace'; key: string; steps: TraceStep[] } | { type: 'text'; key: string; text: string };

/**
 * A run's steps in the order they happened: runs of thinking and tool calls
 * (each becomes one trace row) between the messages the agent wrote. A
 * "Result" that repeats the last message is left out. `live`: the calls of a
 * step still running are running.
 */
export function runSegments(run: Pick<TurnRun, 'steps'> | null | undefined, live: boolean): RunSegment[] {
  const segments: RunSegment[] = [];
  let current: TraceStep[] = [];
  let lastText = '';
  // A run is keyed by its first step, so its key stays the same while it grows and after a message ends it.
  const flush = () => {
    if (!current.length) return;
    segments.push({ type: 'trace', key: `trace:${current[0]!.key}`, steps: current });
    current = [];
  };
  for (const step of run?.steps ?? []) {
    const reasoning = step.reasoning?.trim() || (step.title === 'Thinking' ? step.output?.trim() : '');
    if (reasoning) current.push({ type: 'thought', key: `${step.id}:thought`, text: reasoning, ms: step.title === 'Thinking' ? stepMs(step) : null });
    const calls = callsOf(step.toolCalls);
    calls.forEach((call, index) =>
      current.push({
        type: 'tool',
        key: `${step.id}:${index}`,
        name: call.name,
        input: call.args,
        // A tool step is titled with its call's summary.
        summary: call.summary ?? (calls.length === 1 && !MESSAGE_TITLES.has(step.title) && step.title !== 'Thinking' ? step.title : null),
        state: call.ok === false ? 'failed' : live && step.status === 'running' && call.ok === null ? 'running' : 'ok',
      }),
    );
    if (MESSAGE_TITLES.has(step.title) && step.output?.trim()) {
      const { text, notes } = cleanReply(step.output);
      notes.forEach((note, index) => current.push({ type: 'note', key: `${step.id}:note${index}`, text: note }));
      if (!text) continue;
      if (step.title !== 'Message' && squash(text) === squash(lastText)) continue;
      flush();
      segments.push({ type: 'text', key: `text:${step.id}`, text });
      lastText = text;
    } else if (!calls.length && !reasoning && step.title && step.title !== 'Thinking' && !MESSAGE_TITLES.has(step.title)) {
      // A tool step without its call recorded: its title says what it did.
      current.push({ type: 'tool', key: `${step.id}:step`, name: step.title, summary: null, state: step.status === 'failed' ? 'failed' : live && step.status === 'running' ? 'running' : 'ok' });
    }
  }
  flush();
  return segments;
}

/**
 * Every step of a finished run for its trace sheet: thoughts, tool calls,
 * the program's notes, and what the agent said on the way, as bullet lines.
 * What the reply already says (`reply`) is not repeated.
 */
export function runTrace(run: Pick<TurnRun, 'steps'> | null | undefined, reply: string): TraceStep[] {
  const shown = squash(reply);
  return runSegments(run, false).flatMap((segment): TraceStep[] => {
    if (segment.type === 'trace') return segment.steps;
    const said = squash(segment.text);
    return said && shown.includes(said) ? [] : [{ type: 'thought', key: segment.key, text: segment.text }];
  });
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
 * the turn's files that are not among the files it changed.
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
  /**
   * `typed`: a typed answer is offered only where the server takes one (Ensemble Node's `custom` rule): the
   * agent said `allowCustom`, or it offers no options and is not a paired computer's question.
   */
  | { kind: 'question'; ask: Ask; question: string; options: string[]; typed: boolean; approveOn: string | null };

export function askView(ask: Ask): AskView {
  const rules = askRules(ask);
  if (ask.event === 'question') {
    const allowCustom = ask.detail && typeof ask.detail === 'object' ? (ask.detail as { allowCustom?: unknown }).allowCustom : undefined;
    const options = askOptions(ask);
    const typed = allowCustom === true || (options.length === 0 && !rules.fromComputer);
    return { kind: 'question', ask, question: ask.title, options, typed, approveOn: rules.approveOn };
  }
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
  `(^|[\\s([{"'\u201c\u2018*_>\u2014-])([${LOWER}0-9][${LOWER}${UPPER}0-9]+[)\\]"'\u2019\u201d*_]*[.!?\u2026]+[)\\]"'\u2019\u201d]*)(\\*\\*|__|\\*|_)?(?=[${UPPER}][${LOWER}'\u2019]*(?:[\\s,;:!?\u2026"'\u201d)\\]*_]|$))`,
  'g',
);
/** "indexingI'll": a word run straight into "I'll", "I'm", "I've" or "I'd", which never happens in prose. */
const GLUE_PRONOUN = new RegExp(`([${LOWER}]{2,})(?=I['\u2019](?:ll|m|ve|d)\\b)`, 'g');

/**
 * Emphasis marks after a join ("…summarising.**Trellis is…**") open the next
 * message, unless they close one opened before them in the line ("**done.**Next").
 */
function splitGlue(_match: string, before: string, word: string, marks: string | undefined, offset: number, whole: string): string {
  if (!marks) return `${before}${word}\n\n`;
  const upTo = whole.slice(0, offset + before.length + word.length);
  const opened = upTo.split(marks).length - 1;
  return opened % 2 === 1 ? `${before}${word}${marks}\n\n` : `${before}${word}\n\n${marks}`;
}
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
        .map((part, index) => (index % 2 === 1 ? part : part.replace(GLUE, splitGlue).replace(GLUE_PRONOUN, '$1\n\n')))
        .join('');
    })
    .join('\n');
}

/** How long a finished turn worked, when the server says when it started and ended. */
export function workedMs(turn: Pick<Turn, 'startedAt' | 'finishedAt'>): number | null {
  const from = turn.startedAt ? Date.parse(turn.startedAt) : NaN;
  const to = turn.finishedAt ? Date.parse(turn.finishedAt) : NaN;
  return Number.isFinite(from) && Number.isFinite(to) && to >= from ? to - from : null;
}

// ---------- A thread as chat rows ----------

export type ChatItem =
  | { type: 'me'; key: string; text: string; pending: boolean }
  /**
   * One row for a run of thinking and tool calls. `steps` when the run is
   * known (a live turn); otherwise `runId` reads the turn's steps when the
   * row is opened. `reply` is what the answer under it already says.
   */
  | { type: 'trace'; key: string; label: TraceLabel; steps: TraceStep[] | null; runId: string | null; notes: string[]; reply: string; hint: string | null }
  /** The agent's words. `last`: the end of a finished answer, with Copy. */
  | { type: 'reply'; key: string; text: string; streaming: boolean; last: boolean }
  | { type: 'note'; key: string; text: string; tone: 'muted' | 'error' }
  | { type: 'artifacts'; key: string; chips: Artifact[]; images: TurnFile[]; engine: string | null; jobId: string }
  /** The files a turn changed, as one row (view only; the diff is for the computer or the web). */
  | { type: 'changes'; key: string; files: ChangedFile[]; added: number; removed: number; prUrl: string | null }
  | { type: 'ci'; key: string; text: string }
  /** `by`: a role of the thread's team asks (answered here as in the role's own thread). */
  | { type: 'ask'; key: string; view: AskView; by?: string };

/** The latest turn that changed files: the files it left beside its changes are shown after it. */
export function changesTurn(turns: readonly Turn[]): Turn | null {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index]!;
    if (turn.files.length) return turn;
  }
  return null;
}

/** "Edited 3 files" and the +/− counts of a turn's changes. */
export function changesWords(files: readonly ChangedFile[]): { text: string; added: number; removed: number } {
  const added = files.reduce((sum, file) => sum + file.added, 0);
  const removed = files.reduce((sum, file) => sum + file.removed, 0);
  return { text: `Changed ${files.length === 1 ? 'a file' : `${files.length} files`}`, added, removed };
}

/**
 * Every row of a thread, oldest first, as the Claude and ChatGPT iPhone apps
 * lay a chat out: what you asked; while a turn works, a short row for each
 * run of thinking and tool calls between the messages it writes; once it
 * finished, one "Worked for 2m 38s" row (its steps open in the trace sheet)
 * and its answer; how it ended if it did not finish; its changes, the files
 * it left and the checks. The thread's asks come last, above the composer.
 */
export function chatItems(detail: { turns: readonly Turn[]; asks: readonly Ask[]; teamAsks?: readonly (Ask & { role: { name: string } })[] }, run: Pick<TurnRun, 'steps'> | null | undefined, files: readonly TurnFile[] | undefined): ChatItem[] {
  const items: ChatItem[] = [];
  const last = detail.turns.at(-1);
  const withFiles = changesTurn(detail.turns);
  for (const turn of detail.turns) {
    const live = isLive(turn.status);
    const latest = turn === last;
    // A turn Ensemble started for the lead with its roles' reports is not a message you sent.
    if (turn.wake) items.push({ type: 'note', key: `${turn.id}:wake`, text: "Woken by the team: the roles finished their steps, and the lead goes on with their reports.", tone: 'muted' });
    else items.push({ type: 'me', key: `${turn.id}:me`, text: askedText(turn.instructions), pending: turn.id.startsWith('local-') });
    const summary = cleanReply(turn.summary ?? '');
    if (latest && live && run?.steps.length) {
      // Working: each run of steps as its row, between the messages written so far.
      const segments = runSegments(run, true);
      segments.forEach((segment, index) => {
        const end = index === segments.length - 1;
        if (segment.type === 'text') {
          items.push({ type: 'reply', key: `${turn.id}:${segment.key}`, text: segment.text, streaming: end, last: false });
        } else {
          const label = traceLabel(segment.steps, { live: end });
          items.push({ type: 'trace', key: `${turn.id}:${segment.key}`, label, steps: segment.steps, runId: null, notes: [], reply: '', hint: null });
        }
      });
    } else {
      // Finished (or not started): one row that opens the turn's steps, then the answer.
      const ms = live ? null : workedMs(turn);
      const calls = turn.toolCalls ?? 0;
      if (!live && (turn.runId || calls || summary.notes.length)) {
        const label: TraceLabel = ms ? traceLabel([], { durationMs: ms }) : { text: calls ? `Used ${plural(calls, 'tool', 'tools')}` : 'Steps', icon: 'tools', running: false, failed: 0 };
        items.push({ type: 'trace', key: `${turn.id}:worked`, label, steps: null, runId: turn.runId ?? null, notes: summary.notes, reply: summary.text, hint: calls ? plural(calls, 'tool call', 'tool calls') : null });
      }
      if (summary.text) items.push({ type: 'reply', key: `${turn.id}:reply`, text: summary.text, streaming: live, last: !live });
      else if (live) items.push({ type: 'note', key: `${turn.id}:status`, text: turn.progress ?? statusWords(turn.status), tone: 'muted' });
    }
    if (turn.status === 'failed' || turn.status === 'interrupted' || turn.status === 'blocked') {
      items.push({ type: 'note', key: `${turn.id}:error`, text: turn.error ? `${statusWords(turn.status)}: ${turn.error}` : statusWords(turn.status), tone: 'error' });
    } else if (turn.status === 'cancelled') {
      items.push({ type: 'note', key: `${turn.id}:stopped`, text: 'Stopped. What it did so far is kept.', tone: 'muted' });
    }
    if (turn.files.length && !live) {
      if (turn === withFiles) {
        const art = files ? turnArtifacts(turn.files, files) : { chips: [], images: [] };
        if (art.chips.length || art.images.length) items.push({ type: 'artifacts', key: `${turn.id}:files`, chips: art.chips, images: art.images, engine: turn.provider, jobId: turn.id });
      }
      const words = changesWords(turn.files);
      items.push({ type: 'changes', key: `${turn.id}:changes`, files: turn.files, added: words.added, removed: words.removed, prUrl: pullRequestUrl(turn) });
      const ci = checksLine(turn);
      if (ci) items.push({ type: 'ci', key: `${turn.id}:ci`, text: ci });
    }
  }
  for (const ask of detail.asks) if (ask.canAnswer) items.push({ type: 'ask', key: `ask:${ask.id}`, view: askView(ask) });
  for (const ask of detail.teamAsks ?? []) if (ask.canAnswer) items.push({ type: 'ask', key: `ask:${ask.id}`, view: askView(ask), by: ask.role.name });
  return items;
}
