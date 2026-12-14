import type { DecideBody } from '../hub/decisions';

/**
 * How the cards in a Node chat that are an Ensemble decision underneath are
 * answered and worded, as Ensemble Node does it (`lib/checkpoints.ts`,
 * `lib/cards.ts`, `lib/decisions.ts` in ensemble-node): a computer's question
 * (`computer`) and a run's question (`run_decision`). Pure, tested in
 * `card-answers.test.ts`; the chat's buttons are in `approvals-decide.ts`,
 * and Needs me words a computer's question with the same rules.
 */

type CardData = Record<string, unknown> | null | undefined;

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The Ensemble decision behind a card, or null when it cannot be answered from here. */
export function cardDecisionId(data: CardData): string | null {
  return text(data?.decisionId) || null;
}

// ── A computer's question ────────────────────────────────────────────────────

/**
 * What a computer card asks about: the node's computer tools in a folder or
 * at an address; one of the agent's own calls (`own_folder`, `own_address`,
 * `own_call`, `own_unnamed`, `own`); or an app on a screen.
 */
export type ComputerAskKind = 'folder' | 'origin' | 'own_folder' | 'own_address' | 'own_call' | 'own_unnamed' | 'own' | 'app';

const OWN_KINDS = new Map<string, ComputerAskKind>([
  ['write', 'own_folder'],
  ['origin', 'own_address'],
  ['program', 'own_call'],
  ['tool', 'own_call'],
  ['unnamed', 'own_unnamed'],
]);

/** Ensemble's answers for each kind of own call, for a card that does not name its kind. */
const OWN_ANSWERS: readonly (readonly [ComputerAskKind, readonly string[]])[] = [
  ['own_folder', ['allow changes and commands', 'allow changes and commands for this run']],
  ['own_address', ['allow this address', 'allow this address for this run']],
  ['own_call', ['allow once', 'allow for this run']],
  ['own_unnamed', ['allow once']],
];

const optionList = (data: CardData): string[] =>
  Array.isArray(data?.options) ? data.options.filter((row): row is string => typeof row === 'string' && row.trim().length > 0).map((row) => row.trim()) : [];

export function computerAskKind(data: CardData): ComputerAskKind {
  if (data?.scope === 'app') return 'app';
  const own = data?.own && typeof data.own === 'object' ? (data.own as { kind?: unknown }) : null;
  if (typeof own?.kind === 'string') return OWN_KINDS.get(own.kind) ?? 'own';
  const options = new Set(optionList(data).map((row) => row.toLowerCase()));
  const named = OWN_ANSWERS.find(([, answers]) => answers.length === options.size && answers.every((answer) => options.has(answer)));
  if (named) return named[0];
  // The node's computer tools answer Once, This mission or Always; only the agent's own calls say Allow.
  if (own || [...options].some((option) => /^allow\b/.test(option))) return 'own';
  return data?.scope === 'origin' ? 'origin' : 'folder';
}

export const ownAsk = (kind: ComputerAskKind): boolean => kind === 'own' || kind.startsWith('own_');

/** The options a computer's question offers, in its order; "Once" when it names none. */
export function computerOptions(data: CardData): string[] {
  const options = optionList(data);
  return options.length ? [...new Set(options)].slice(0, 4) : ['Once'];
}

export type ComputerChoice = { option: string; label: string };

/**
 * The computer's answers as buttons, as Ensemble Node draws them. The node's
 * computer tools: the lasting one first ("Allow in this folder from now on",
 * "Only this mission", "Just once"). The agent's own calls and an app on a
 * screen: Ensemble's own answers in its order ("Allow", "Allow for this
 * run"…). Each sends Ensemble's words for it (`option`).
 */
export function computerChoices(data: CardData): ComputerChoice[] {
  const kind = computerAskKind(data);
  if (kind === 'app' || ownAsk(kind)) {
    return computerOptions(data).map((option) => ({ option, label: kind === 'own' ? option : option.replace(/^allow (?:changes and commands|this address)(?= for this run$|$)/i, 'Allow') }));
  }
  const rank = (option: string) => (/^always/i.test(option) ? 0 : /mission/i.test(option) ? 1 : /^once$/i.test(option) ? 2 : 3);
  const site = data?.scope === 'origin';
  return computerOptions(data)
    .map((option, at) => ({ option, at }))
    .sort((a, b) => rank(a.option) - rank(b.option) || a.at - b.at)
    .map(({ option }) => ({
      option,
      label: /^always/i.test(option) ? (site ? 'Allow this address from now on' : 'Allow in this folder from now on') : /mission/i.test(option) ? 'Only this mission' : /^once$/i.test(option) ? 'Just once' : option,
    }));
}

/** An answer about the agent's own calls or an app, short: "For this run", "From now on", "Once". */
export function answerScope(answer: string): string {
  if (/for this run$/i.test(answer)) return 'For this run';
  if (/^allow once$/i.test(answer)) return 'Once';
  if (/^allow (changes and commands|this address)$/i.test(answer)) return 'From now on';
  return answer;
}

const VERBS: Record<string, string> = { run: 'run commands', git: 'read git', files: 'change files', http: 'call', browse: 'browse', read: 'share files' };

/** What a computer card asks for, after "to": "browse walmart.com", "run commands in live-test", "use Bitwarden on your screen". */
export function computerAskAction(data: CardData): string {
  const kind = computerAskKind(data);
  const label = text(data?.label);
  if (kind === 'app') return `use ${label || 'an app'} on ${data?.screen === 'agent' ? 'its own screen' : 'your screen'}`;
  if (kind === 'own_call') {
    const named = (data?.own as { kind?: unknown } | null | undefined)?.kind;
    const use = named === 'tool' || (named !== 'program' && /^use:/i.test(text(data?.call)));
    return `${use ? 'use' : 'run'} ${label || 'a program'}`;
  }
  if (kind === 'own_unnamed') return `${data?.capability === 'read' ? 'read' : 'change'} ${label || 'files it does not name'}`;
  if (kind === 'own') return `use its own tools${label ? ` for ${label}` : ''}`;
  const capability = text(data?.capability) || 'run';
  const place = label || (data?.scope === 'origin' ? 'a website' : 'a folder');
  if (data?.scope === 'origin' || capability === 'browse' || capability === 'http') return `${capability === 'http' ? 'call' : 'browse'} ${place}`;
  return `${VERBS[capability] ?? 'use the computer'} in ${place}`;
}

/** What the card's place line names: a folder, an address, a program, an app; null when the card names none. */
export function computerWhere(data: CardData): { icon: 'folder' | 'globe' | 'terminal' | 'device'; name: string; label: string } | null {
  const label = text(data?.label);
  if (!label) return null;
  switch (computerAskKind(data)) {
    case 'folder':
    case 'own_folder':
      return { icon: 'folder', name: 'Folder', label };
    case 'origin':
    case 'own_address':
      return { icon: 'globe', name: 'Website', label };
    case 'own_call':
      return { icon: 'terminal', name: 'Program', label };
    case 'app':
      return { icon: 'device', name: 'App', label };
    default:
      return null;
  }
}

/** What answering a computer's question sends: the option picked travels as `reason`. */
export function computerDecision(option: string | null): DecideBody {
  return option ? { decision: 'allow', scope: 'once', reason: option } : { decision: 'deny', scope: 'once' };
}

/** How a computer card reads straight after an answer here. */
export function computerAnswered(option: string | null, now = new Date()): LocalAnswer {
  return { status: option ? 'allowed' : 'denied', answer: option ?? 'No', answeredAt: now.toISOString() };
}

// ── A run's question ─────────────────────────────────────────────────────────

/**
 * How a run's card is answered from the phone, as the server takes it
 * (hub-api `routes/decisions.ts` `applyAnswer`):
 * - on-computer: only its computer answers it. The server refuses any answer
 *   from the web or a phone (allow and deny alike), so the card offers none.
 * - question: an option (the recommended one marked); a typed answer only where
 *   the server takes one (`custom`: the agent said `allowCustom`, or it offers no
 *   options and does not run on a paired computer, Ensemble Node's rule); with
 *   neither, Continue.
 * - permission: Allow once or Don't allow.
 * `confirm`: an allow is confirmed first.
 */
export type RunDecisionView =
  | { kind: 'on-computer'; computer: string }
  | { kind: 'question'; options: string[]; recommended: string | null; custom: boolean; confirm: boolean }
  | { kind: 'permission'; confirm: boolean };

export function runDecisionView(data: CardData): RunDecisionView {
  if (data?.computerOnly === true) return { kind: 'on-computer', computer: text(data.computer) || 'its computer' };
  const options = [...new Set(optionList(data))];
  const confirm = data?.confirm === true;
  if (data?.event === 'question' || options.length) {
    const recommended = text(data?.recommended);
    // A paired computer's question takes typed words only when it asks for them.
    const device = Boolean(text(data?.computer) || text(data?.deviceId));
    return { kind: 'question', options, recommended: recommended && options.includes(recommended) ? recommended : null, custom: data?.allowCustom === true || (!options.length && !device), confirm };
  }
  return { kind: 'permission', confirm };
}

/** What to send for a run's answer. A question's answer travels as `reason`. */
export function runDecisionBody(choice: { allow: boolean; answer?: string | null; confirmed?: boolean }): DecideBody {
  const answer = choice.answer?.trim();
  return { decision: choice.allow ? 'allow' : 'deny', scope: 'once', ...(answer ? { reason: answer } : {}), ...(choice.confirmed ? { confirmed: true } : {}) };
}

/** How a run's card reads straight after an answer here. */
export function runDecisionAnswered(body: DecideBody, now = new Date()): LocalAnswer {
  return { status: 'answered', answer: body.reason ?? null, answeredAt: now.toISOString(), decision: body.decision, answeredBy: 'owner' };
}

/** The coding agent a run's card names ("GitHub Copilot"), else null. */
export function runAgent(data: CardData): string | null {
  for (const value of [data?.agentName, data?.agent]) {
    const name = text(value);
    if (name && name !== 'other') return name;
  }
  return null;
}

/** What a run asks permission for, after "to": "run python3 search.py", or its own words. */
export function runAsk(data: CardData): string {
  const command = text(data?.command);
  if (command) return `run ${command.split('\n')[0]!.slice(0, 160)}`;
  const title = (text(data?.title) || 'do something').replace(/\?$/, '');
  return title.charAt(0).toLowerCase() + title.slice(1);
}

// ── How an answered card reads ───────────────────────────────────────────────

/**
 * A settled computer card's line, around the node's chip: "Allowed [@node] to
 * browse walmart.com · Once", "Didn't allow [@node] to …", "No answer in time:
 * [@node] asked to …". Null while it waits.
 */
export function computerSettled(data: CardData): { before: string; after: string } | null {
  const status = text(data?.status);
  const action = computerAskAction(data);
  const kind = computerAskKind(data);
  const answer = text(data?.answer);
  const how = answer && (kind === 'app' || ownAsk(kind)) ? answerScope(answer) : answer;
  if (status === 'allowed') return { before: 'Allowed', after: `to ${action}${how && how !== 'No' ? ` · ${how}` : ''}` };
  if (status === 'denied') return { before: "Didn't allow", after: `to ${action}` };
  if (status === 'expired') return { before: 'No answer in time:', after: `asked to ${action}` };
  return null;
}

/** A settled run question's line: "Answered: “SQLite”", "Allowed GitHub Copilot to run npm test · Once", "Skipped, the agent chose: …". */
export function runDecisionSettled(data: CardData, handle: string | null): string | null {
  const status = text(data?.status) || 'pending';
  if (status === 'pending') return null;
  const agent = runAgent(data) ?? 'the agent';
  const question = data?.event === 'question';
  const what = question ? text(data?.title) || 'its question' : runAsk(data);
  const by = data?.answeredBy === 'node' && handle ? `@${handle}` : null;
  if (status === 'answered' || status === 'decided') {
    const answer = text(data?.answer);
    if (data?.decision === 'deny') return question ? `Skipped, the agent chose: ${what}` : `${by ? `${by} didn't allow` : "Didn't allow"} ${agent} to ${what}`;
    if (question) return answer ? `${by ? `${by} answered` : 'Answered'}: “${answer}”` : `${by ? `${by} answered` : 'Answered'}: ${what}`;
    return `${by ? `${by} allowed` : 'Allowed'} ${agent} to ${what} · ${answer && !/^(allow|yes)$/i.test(answer) ? answer : 'Once'}`;
  }
  if (status === 'expired') return `No answer in time: ${question ? what : `${agent} asked to ${what}`}`;
  if (status === 'closed') return `The run ended before an answer: ${question ? what : `${agent} asked to ${what}`}`;
  return 'Answered';
}

/** A run card's heading while it waits: "GitHub Copilot asks you", "@notes's run wants to run a command". */
export function runDecisionTitle(data: CardData, handle: string | null): string {
  const asker = runAgent(data) ?? (handle ? `@${handle}'s run` : 'A run');
  if (data?.event === 'question') return `${asker} asks you`;
  return text(data?.command) ? `${asker} wants to run a command` : `${asker} asks for permission`;
}

// ── Answered here, before the server says so ─────────────────────────────────

/** An answer given here that the card does not show yet. */
export type LocalAnswer = { status: string; answer?: string | null; answeredAt: string; decision?: 'allow' | 'deny'; answeredBy?: string };

/** The card as it reads now: its own data, or the answer just given here while it still says pending. */
export function withLocalAnswer(data: Record<string, unknown>, local: LocalAnswer | null | undefined): Record<string, unknown> {
  if (!local || (text(data.status) || 'pending') !== 'pending') return data;
  return { ...data, ...local };
}


/** A secret's save older than this is stuck, and the card waits on its owner again (hub-api node/node-secrets.ts `SAVE_STALE_MS`). */
const SECRET_SAVE_STALE_MS = 30_000;

/**
 * Whether a card waits on its owner, as Ensemble's Needs me counts it (hub-api node/needs-me.ts `cardWaits`,
 * node/routes.ts `pendingApprovals`; Ensemble Node's `waitsOnOwner`): pending, a sign-in its computer works on or
 * whose site asks for a code, a secret whose save is stuck. A card being carried out (applying, saving, running) no
 * longer waits: Ensemble works on the answer.
 */
export function waitsOnOwner(data: Record<string, unknown>, now = Date.now()): boolean {
  const status = text(data.status) || 'pending';
  if (status === 'pending') return data.type !== 'live' && data.type !== 'device_code';
  if (data.type === 'login') return status === 'working' || status === 'needs_code';
  if (data.type === 'secret' && status === 'saving') return typeof data.savingAt === 'string' && now - Date.parse(data.savingAt) > SECRET_SAVE_STALE_MS;
  return false;
}
