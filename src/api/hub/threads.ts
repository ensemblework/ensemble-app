import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';
import { sendWatch } from '../presence';
import { decideKey, decisionKeys, takeOutOfNeedsMe, type Decision } from './decisions';
import { engineAssign, isCodeEngine, type EngineModel } from './models-view';
import type { TeamChoice } from './roles-model';
import { shellKeys } from './shell';
import { keptThreadSkills, ThreadSkillsSchema, type ThreadSkills } from './thread-skills-model';
import { mockAgents } from '@/mocks/agents';

/**
 * Agents threads: the Code tab's agent on a paired computer.
 * Server (ensemblework/ensemble `apps/hub-api/src`): `routes/code-threads.ts`
 * (threads, steer), `routes/agents.ts` (`card()` for each turn,
 * `POST /api/agent/assign`, `POST /api/agent/jobs/:id/stop`, the job log),
 * `routes/job-files.ts` (a turn's files) and `routes/runs.ts` (a turn's steps).
 *
 * A thread is a task; each turn is one run of the agent on that task, and a
 * turn continues the one before it in the agent's own session.
 */

const PlaceSchema = z
  .object({
    deviceId: z.string().nullable(),
    deviceName: z.string().nullable(),
    folder: z.string().nullable(),
  })
  .loose();
export type ThreadPlace = z.infer<typeof PlaceSchema>;

export const ThreadSummarySchema = z
  .object({
    id: z.string(),
    title: z.string(),
    updatedAt: z.string(),
    parentId: z.string().nullable().optional(),
    turns: z.number(),
    last: z
      .object({
        id: z.string(),
        status: z.string(),
        engine: z.string().nullable(),
        model: z.string().nullable(),
      })
      .loose()
      .nullable(),
    place: PlaceSchema,
    /** The project the thread is filed under on the web's Code tab, if any. */
    project: z.object({ id: z.string(), name: z.string() }).loose().nullable().optional(),
    /** A role's thread working for its lead's team (`parentId` is the lead's thread): the role it works as. */
    role: z.object({ id: z.string(), name: z.string() }).loose().nullable().optional(),
    createdAt: z.string().optional(),
    /** In the Bin (`?bin=1` only): when it was deleted, and when it goes for good. */
    deletedAt: z.string().nullable().optional(),
    purgeAt: z.string().nullable().optional(),
  })
  .loose();
export type ThreadSummary = z.infer<typeof ThreadSummarySchema>;

export const ThreadListSchema = z.object({ threads: z.array(ThreadSummarySchema) }).loose();

export const ChangedFileSchema = z.object({ path: z.string(), added: z.number(), removed: z.number() }).loose();
export type ChangedFile = z.infer<typeof ChangedFileSchema>;

/** One thing a turn produced: a pull request, a commit or a branch (`results`). */
export const TurnResultSchema = z.object({ kind: z.string(), url: z.string().nullable().optional(), sha: z.string().nullable().optional() }).loose();
export type TurnResult = z.infer<typeof TurnResultSchema>;

const CompletionSchema = z
  .object({
    checks: z.object({ state: z.string().optional(), passed: z.number().optional(), failed: z.number().optional() }).loose().nullable().optional(),
    pr: z.object({ state: z.string().optional(), url: z.string().nullable().optional() }).loose().nullable().optional(),
    accepted: z.object({ state: z.string().optional() }).loose().nullable().optional(),
  })
  .loose();

export const TurnSchema = z
  .object({
    id: z.string(),
    status: z.string(),
    instructions: z.string(),
    summary: z.string().nullable(),
    progress: z.string().nullable(),
    error: z.string().nullable(),
    provider: z.string().nullable(),
    model: z.string().nullable(),
    runId: z.string().nullable().optional(),
    folder: z.string().nullable().optional(),
    branch: z.string().nullable().optional(),
    deviceId: z.string().nullable(),
    unattended: z.boolean().optional(),
    accessMode: z.string().nullable().optional(),
    files: z.array(ChangedFileSchema).default([]),
    deviceReviewId: z.string().nullable().optional(),
    reviewId: z.string().nullable().optional(),
    results: z.array(z.unknown()).default([]),
    completion: CompletionSchema.nullable().optional(),
    steer: z.boolean().optional(),
    /** Tool calls the turn made (`card().toolCalls`). */
    toolCalls: z.number().nullable().optional(),
    /** The thinking, context window and fast mode the turn ran with. */
    reasoningEffort: z.string().nullable().optional(),
    contextTier: z.string().nullable().optional(),
    fast: z.boolean().nullable().optional(),
    /** A turn Ensemble started for a team's lead with its roles' reports (not one you sent). */
    wake: z.boolean().optional(),
    createdAt: z.string(),
    startedAt: z.string().nullable(),
    finishedAt: z.string().nullable(),
  })
  .loose();
export type Turn = z.infer<typeof TurnSchema>;

/** A decision the thread's agent waits on (`publicDecision`), answered in place. */
export const AskSchema = z
  .object({
    id: z.string(),
    source: z.string(),
    event: z.string(),
    toolName: z.string().nullable(),
    title: z.string(),
    cwd: z.string().nullable(),
    canAnswer: z.boolean(),
    detail: z.unknown().optional(),
    sessionId: z.string().nullable().optional(),
  })
  .loose();
export type Ask = z.infer<typeof AskSchema>;

const TeamChoiceSchema = z.object({ on: z.boolean(), roleIds: z.array(z.string()) }).loose();

/** A role's thread of a lead's team (`TeamChild` in `roles/team-run.ts`). */
export const TeamChildSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    role: z.object({ id: z.string(), name: z.string() }).loose(),
    agent: z.string().nullable().optional(),
    model: z.string().nullable().optional(),
    state: z.string(),
    lastLine: z.string().nullable().optional(),
    needsYou: z.boolean().optional(),
    question: z.string().nullable().optional(),
    round: z.number().catch(1),
    branch: z.string().nullable().optional(),
    report: z.string().nullable().optional(),
    backup: z.string().nullable().optional(),
    updatedAt: z.string().optional(),
  })
  .loose();
export type TeamChild = z.infer<typeof TeamChildSchema>;

export const TeamFindingSchema = z.object({ severity: z.string(), text: z.string(), file: z.string().optional(), line: z.number().optional() }).loose();
export type TeamFinding = z.infer<typeof TeamFindingSchema>;

/** A role's report to its lead, one per finished step. */
export const TeamReportSchema = z
  .object({
    childId: z.string(),
    jobId: z.string(),
    role: z.string(),
    agent: z.string().nullable().optional(),
    model: z.string().nullable().optional(),
    round: z.number().catch(1),
    outcome: z.string().catch(''),
    text: z.string().catch(''),
    findings: z.array(TeamFindingSchema).catch([]),
    at: z.string(),
  })
  .loose();
export type TeamReport = z.infer<typeof TeamReportSchema>;

/** One step of the lead's plan, as it last kept it. */
export const PlanStepSchema = z.object({ title: z.string(), roles: z.array(z.string()).catch([]), status: z.string().catch('todo') }).loose();
export type TeamPlanStep = z.infer<typeof PlanStepSchema>;

/** A role's ask, answered in the lead's thread as in the role's own. */
export const TeamAskSchema = AskSchema.extend({
  role: z.object({ id: z.string(), name: z.string() }).loose(),
  thread: z.object({ id: z.string(), title: z.string() }).loose(),
});
export type TeamAsk = z.infer<typeof TeamAskSchema>;

export const ThreadDetailSchema = z
  .object({
    thread: z
      .object({
        id: z.string(),
        title: z.string(),
        place: PlaceSchema,
        /** The team the latest turn ran with: the next message carries it on, off included. */
        team: TeamChoiceSchema.nullable().optional(),
        /** Connected-app tools the latest turn left off: the next message carries them on. */
        toolsOff: z.array(z.string()).nullable().optional(),
        /** The skills choice the latest turn ran with (ensemble #672): the next message carries it on. */
        skills: ThreadSkillsSchema.nullable().optional().catch(undefined),
        /** A role's thread: its lead's thread, and the role. */
        parent: z.object({ id: z.string(), title: z.string() }).loose().nullable().optional(),
        role: z.object({ id: z.string(), name: z.string() }).loose().nullable().optional(),
        roleTitle: z.string().optional(),
      })
      .loose(),
    turns: z.array(TurnSchema),
    asks: z.array(AskSchema).default([]),
    /** A lead's team: its roles' threads, the plan, the reports and the roles' asks. */
    children: z.array(TeamChildSchema).optional(),
    plan: z.array(PlanStepSchema).nullable().optional(),
    reports: z.array(TeamReportSchema).optional(),
    teamAsks: z.array(TeamAskSchema).optional(),
    wakes: z.object({ count: z.number(), max: z.number() }).loose().optional(),
  })
  .loose();
export type ThreadDetail = z.infer<typeof ThreadDetailSchema>;

const StepSchema = z
  .object({
    id: z.string(),
    index: z.number(),
    title: z.string(),
    status: z.string(),
    output: z.string().nullable().optional(),
    reasoning: z.string().nullable().optional(),
    startedAt: z.string().nullable().optional(),
    endedAt: z.string().nullable().optional(),
    toolCalls: z.unknown().optional(),
  })
  .loose();
export type RunStep = z.infer<typeof StepSchema>;
const RunSchema = z.object({ run: z.object({ id: z.string(), startedAt: z.string(), endedAt: z.string().nullable(), steps: z.array(StepSchema) }).loose() }).loose();
export type TurnRun = z.infer<typeof RunSchema>['run'];

const LogSchema = z.object({ chunks: z.array(z.object({ seqFrom: z.number(), text: z.string() }).loose()) }).loose();

const TurnFileSchema = z.object({ path: z.string(), status: z.string(), added: z.number(), removed: z.number(), binary: z.boolean().optional(), stored: z.boolean().optional() }).loose();
export type TurnFile = z.infer<typeof TurnFileSchema>;
const TurnFilesSchema = z.object({ files: z.array(TurnFileSchema) }).loose();

export const threadKeys = {
  all: ['threads'] as const,
  list: () => [...threadKeys.all, 'list'] as const,
  bin: () => [...threadKeys.all, 'bin'] as const,
  projects: () => [...threadKeys.all, 'projects'] as const,
  details: () => [...threadKeys.all, 'detail'] as const,
  detail: (id: string) => [...threadKeys.details(), id] as const,
  run: (runId: string) => [...threadKeys.all, 'run', runId] as const,
  log: (jobId: string) => [...threadKeys.all, 'log', jobId] as const,
  files: (jobId: string) => [...threadKeys.all, 'files', jobId] as const,
};

export const LIVE_STATUSES: ReadonlySet<string> = new Set(['queued', 'claimed', 'running', 'stopping', 'waiting_approval']);

export function isLive(status: string | null | undefined): boolean {
  return Boolean(status && LIVE_STATUSES.has(status));
}

/** How often a live turn's steps and log are read again (the web reads them every 1.5 s and 2 s). */
const LIVE_POLL_MS = 1500;

export function useThreads() {
  return useQuery({
    queryKey: threadKeys.list(),
    queryFn: ({ signal }) =>
      config.useMocks ? Promise.resolve(mockAgents.threadsNow()) : apiFetch('/api/agent/threads', { schema: ThreadListSchema, signal }).then((r) => r.threads),
  });
}

/** `poll`: read a live thread again every few seconds; off while the screen is not in front. */
export function useThread(id: string, poll = true) {
  return useQuery({
    queryKey: threadKeys.detail(id),
    queryFn: ({ signal }) => (config.useMocks ? mockAgents.thread(id) : apiFetch(`/api/agent/threads/${id}`, { schema: ThreadDetailSchema, signal })),
    // A live turn's status and progress change without an event when the stream is closed.
    refetchInterval: (query) => (poll && query.state.data?.turns.some((turn) => isLive(turn.status)) ? 4000 : false),
  });
}

/** A turn's steps (thinking, tool calls, messages), read again while it works. */
export function useTurnRun(runId: string | null | undefined, live: boolean) {
  return useQuery({
    queryKey: threadKeys.run(runId ?? ''),
    enabled: Boolean(runId),
    queryFn: ({ signal }) => (config.useMocks ? mockAgents.run(runId!) : apiFetch(`/api/runs/${runId}`, { schema: RunSchema, signal }).then((r) => r.run)),
    refetchInterval: live ? LIVE_POLL_MS : false,
  });
}

/** The agent's raw output for the terminal tab: the latest log chunks, joined. */
export function useTurnLog(jobId: string | null | undefined, live: boolean, enabled: boolean) {
  return useQuery({
    queryKey: threadKeys.log(jobId ?? ''),
    enabled: Boolean(jobId) && enabled,
    queryFn: ({ signal }) =>
      config.useMocks ? Promise.resolve(mockAgents.log) : apiFetch(`/api/agent/jobs/${jobId}/logs`, { schema: LogSchema, signal }).then((r) => r.chunks.map((chunk) => chunk.text).join('')),
    refetchInterval: live ? 2000 : false,
  });
}

/** The files a finished turn changed, with their status (added, modified, deleted). */
export function useTurnFiles(jobId: string | null | undefined) {
  return useQuery({
    queryKey: threadKeys.files(jobId ?? ''),
    enabled: Boolean(jobId),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockAgents.turnFiles) : apiFetch(`/api/agent/jobs/${jobId}/files`, { schema: TurnFilesSchema, signal }).then((r) => r.files)),
    staleTime: 5 * 60_000,
  });
}

const FileTextSchema = z.object({ file: z.object({ content: z.string().nullable().optional() }).loose().nullable().optional() }).loose();

/** A turn's text file as the computer sent it when the run ended (or read live). Null when only the computer has it. */
export function turnFileText(jobId: string, path: string): Promise<string | null> {
  if (config.useMocks) return Promise.resolve(`${path}\n`);
  return apiFetch(`/api/agent/jobs/${jobId}/file?path=${encodeURIComponent(path)}`, { schema: FileTextSchema }).then((r) => r.file?.content ?? null);
}

/**
 * The thread is open on the phone (`usePresence` renews it every 15 s): what
 * its agent asks meanwhile is in Needs me at once and holds its alert a minute;
 * closed, those asks alert after a short grace. `{ open, client }`: this
 * launch's mark only, in order (`sendWatch`). Best effort.
 */
export function watchThread(threadId: string, open: boolean, now = false): void {
  sendWatch(`/api/agent/threads/${encodeURIComponent(threadId)}/watch`, open, now);
}

/** Pictures for the thread's next message: files tagged with the thread go to the computer with its turns. */
export function useAttachImages(threadId: string) {
  return useMutation({
    mutationFn: async (images: readonly ThreadImage[]) => {
      if (config.useMocks) return images.length;
      for (const image of images) {
        await apiFetch('/api/documents', { method: 'POST', body: { filename: image.filename, mediaType: image.mediaType, dataBase64: image.base64, tags: { taskIds: [threadId] } } });
      }
      return images.length;
    },
  });
}

// ---------- Sending ----------

export type RunMode = 'ask' | 'review' | 'unattended';

/** What a turn runs with: the agent, its model and thinking, where, how much it may do without asking, and its team. */
export type TurnSettings = {
  engine: string;
  model: string | null;
  /** Thinking (`reasoningEffort`), context window and fast mode; left out: the agent's own defaults. */
  effort?: string | null;
  context?: 'long_context' | null;
  fast?: boolean;
  /** What the computer reported of the model, so thinking and context are only sent where it takes them. */
  view?: EngineModel;
  deviceId: string;
  /** Absolute folder on the computer; null for a new folder in Ensemble's workspace. */
  folder: string | null;
  mode: RunMode;
  /** The roles the turn works with as a team. Every turn says its team, off included, so the thread keeps it. */
  team?: TeamChoice | null;
  /** Connected-app tools the thread leaves off; carried on from turn to turn. */
  toolsOff?: readonly string[] | null;
  /** The thread's skills choice (Ensemble's off, the owner's added, suggestions off); carried on from turn to turn. */
  threadSkills?: ThreadSkills | null;
};

/** The body of `POST /api/agent/assign` for one message in a thread (as the web's Code tab builds it). */
export function turnBody(settings: TurnSettings, instructions: string) {
  const tuning = isCodeEngine(settings.engine)
    ? engineAssign(settings.engine, { model: settings.model ?? '', effort: settings.effort || 'default', context: settings.context ?? null, fast: settings.fast }, settings.view)
    : { engine: settings.engine, ...(settings.model ? { model: settings.model } : {}) };
  return {
    kind: 'code',
    ...tuning,
    instructions,
    ...(settings.folder ? { folder: settings.folder } : {}),
    deviceId: settings.deviceId,
    chat: true,
    surface: 'code',
    branchMode: 'as-is',
    markDone: false,
    mode: settings.mode,
    ...(settings.toolsOff?.length ? { toolsOff: [...settings.toolsOff] } : {}),
    ...(keptThreadSkills(settings.threadSkills) ? { threadSkills: keptThreadSkills(settings.threadSkills) } : {}),
    ...(settings.team ? { team: { on: settings.team.on, roleIds: [...settings.team.roleIds] } } : {}),
  };
}

/** How the stored turn ran (`runModeOf` on the server). */
export function turnMode(turn: Pick<Turn, 'unattended' | 'accessMode'>): RunMode {
  if (turn.unattended) return 'unattended';
  return turn.accessMode === 'auto' ? 'review' : 'ask';
}

/**
 * The next message runs as the last turn did, in the thread's own place: its agent, model, thinking and
 * context, its mode, the tools it left off and its team (a role's own thread has none of its own).
 */
export function followUpSettings(detail: ThreadDetail): TurnSettings | null {
  const last = detail.turns.filter((turn) => !turn.id.startsWith('local-')).at(-1);
  const deviceId = detail.thread.place.deviceId ?? last?.deviceId ?? null;
  if (!last || !last.provider || !deviceId) return null;
  const child = Boolean(detail.thread.parent || detail.thread.role);
  return {
    engine: last.provider,
    model: last.model && last.model !== 'default' ? last.model : null,
    effort: last.reasoningEffort && last.reasoningEffort !== 'default' ? last.reasoningEffort : null,
    context: last.contextTier === 'long_context' ? 'long_context' : null,
    ...(last.fast ? { fast: true } : {}),
    deviceId,
    folder: detail.thread.place.folder,
    mode: turnMode(last),
    toolsOff: detail.thread.toolsOff ?? null,
    threadSkills: keptThreadSkills(detail.thread.skills),
    team: child ? null : (detail.thread.team ?? null),
  };
}

/** The follow-up with the person's changes from the composer (agent, model, thinking, mode, team) over it. */
export function withChanges(base: TurnSettings, changes: Partial<TurnSettings> | null | undefined): TurnSettings {
  if (!changes) return base;
  const next: TurnSettings = { ...base };
  for (const [key, value] of Object.entries(changes) as [keyof TurnSettings, unknown][]) {
    if (value !== undefined) (next as Record<string, unknown>)[key] = value;
  }
  return next;
}

const AssignSchema = z.object({ jobId: z.string() }).loose();
const SteerSchema = z.object({ jobId: z.string(), delivery: z.string().optional() }).loose();

/** A message shown at once while the server takes it; replaced by the real turn on the next read. */
export function pendingTurn(text: string, settings: TurnSettings | null): Turn {
  const now = new Date().toISOString();
  return {
    id: `local-${now}`,
    status: 'queued',
    instructions: text,
    summary: null,
    progress: null,
    error: null,
    provider: settings?.engine ?? null,
    model: settings?.model ?? null,
    deviceId: settings?.deviceId ?? null,
    files: [],
    results: [],
    createdAt: now,
    startedAt: null,
    finishedAt: null,
  };
}

/**
 * Send a message. While a turn works the message steers it (the turn stops
 * and a new one carries on with the change); otherwise it is the next turn.
 * The message shows at once and is taken back if the server refuses it, so
 * the screen can put the text back in the composer.
 */
export function useSendMessage(threadId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ text, detail, changes }: { text: string; detail: ThreadDetail; changes?: Partial<TurnSettings> | null }) => {
      const base = followUpSettings(detail);
      if (!base) throw new Error('This thread has no computer to run on. Start a new thread.');
      const settings = withChanges(base, changes);
      if (config.useMocks) {
        mockAgents.send(threadId, text, settings.engine);
        return { jobId: 'mock' };
      }
      // A message still on its way (shown at once, `local-…`) is not a turn the server knows yet.
      const turns = detail.turns.filter((turn) => !turn.id.startsWith('local-'));
      const live = [...turns].reverse().find((turn) => isLive(turn.status));
      if (live) {
        return apiFetch(`/api/agent/threads/${threadId}/steer`, { method: 'POST', body: { jobId: live.id, turn: turnBody(settings, text) }, schema: SteerSchema });
      }
      const last = turns.at(-1);
      return apiFetch('/api/agent/assign', { method: 'POST', body: { ...turnBody(settings, text), taskId: threadId, ...(last ? { continueFromJobId: last.id } : {}) }, schema: AssignSchema });
    },
    onMutate: async ({ text, detail, changes }) => {
      const key = threadKeys.detail(threadId);
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<ThreadDetail>(key);
      const base = followUpSettings(detail);
      const shown = before ?? detail;
      const settings = base ? withChanges(base, changes) : null;
      // The thread shows the team this message carries until it reads it back.
      const thread = settings?.team !== undefined ? { ...shown.thread, team: settings.team } : shown.thread;
      client.setQueryData<ThreadDetail>(key, { ...shown, thread, turns: [...shown.turns, pendingTurn(text, settings)] });
      return { before };
    },
    onError: (_error, _input, context) => {
      if (context?.before) client.setQueryData(threadKeys.detail(threadId), context.before);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: threadKeys.detail(threadId) });
      if (!config.useMocks) void client.invalidateQueries({ queryKey: threadKeys.list() });
    },
  });
}

/** Stop the turn at work. Its work so far is kept. */
export function useStopTurn(threadId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) => (config.useMocks ? Promise.resolve(mockAgents.stop(jobId)) : apiFetch(`/api/agent/jobs/${jobId}/stop`, { method: 'POST', body: { team: false } })),
    onMutate: async (jobId) => {
      const key = threadKeys.detail(threadId);
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<ThreadDetail>(key);
      if (before) client.setQueryData<ThreadDetail>(key, { ...before, turns: before.turns.map((turn) => (turn.id === jobId ? { ...turn, status: 'stopping' } : turn)) });
      return { before };
    },
    onError: (_error, _jobId, context) => {
      if (context?.before) client.setQueryData(threadKeys.detail(threadId), context.before);
    },
    onSettled: () => {
      if (config.useMocks) return;
      void client.invalidateQueries({ queryKey: threadKeys.detail(threadId) });
      void client.invalidateQueries({ queryKey: threadKeys.list() });
    },
  });
}

/**
 * An ask answered here: it leaves the thread at once, and a turn that waited
 * only on it shows its agent working again, until the next read says more.
 */
export function withoutAsk(detail: ThreadDetail, id: string): ThreadDetail {
  // A role's ask, answered in its lead's thread: it leaves the team's asks, and the role works on.
  if (detail.teamAsks?.some((ask) => ask.id === id)) {
    const role = detail.teamAsks.find((ask) => ask.id === id)!.thread.id;
    const children = detail.children?.map((child) => (child.id === role && child.state === 'needs_you' ? { ...child, state: 'running', needsYou: false, question: null } : child));
    return { ...detail, teamAsks: detail.teamAsks.filter((ask) => ask.id !== id), ...(children ? { children } : {}) };
  }
  const asks = detail.asks.filter((ask) => ask.id !== id);
  if (asks.length === detail.asks.length) return detail;
  if (asks.some((ask) => ask.canAnswer)) return { ...detail, asks };
  const last = detail.turns.length - 1;
  const turns = detail.turns.map((turn, index) => (index === last && turn.status === 'waiting_approval' ? { ...turn, status: 'running', progress: null } : turn));
  return { ...detail, asks, turns };
}

/** Answer one of the thread's asks: Allow / Don't allow, for once or this session, or a reply to a question. */
export function useAnswerAsk(threadId: string) {
  const client = useQueryClient();
  return useMutation({
    // Needs me hides a request while an answer with this key and its id is on its way.
    mutationKey: decideKey,
    mutationFn: ({ id, decision, scope = 'once', reason, confirmed }: { id: string; decision: 'allow' | 'deny'; scope?: 'once' | 'session'; reason?: string; confirmed?: boolean }) =>
      config.useMocks
        ? Promise.resolve(mockAgents.answer(id))
        : apiFetch(`/api/decisions/${id}/decide`, { method: 'POST', body: { decision, scope, ...(reason ? { reason } : {}), ...(confirmed ? { confirmed: true } : {}) } }),
    onMutate: async ({ id }) => {
      const key = threadKeys.detail(threadId);
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<ThreadDetail>(key);
      if (before) client.setQueryData<ThreadDetail>(key, withoutAsk(before, id));
      // The answer leaves Needs me's count at once too, when it lists it.
      takeOutOfNeedsMe(client, id);
      return { before };
    },
    onError: (error, _input, context) => {
      // Answered somewhere else first (409): it stays gone.
      if (error instanceof ApiError && error.status === 409) return;
      if (context?.before) client.setQueryData(threadKeys.detail(threadId), context.before);
    },
    onSettled: (_result, error, { id }) => {
      if (config.useMocks) {
        // Mock mode: answered here, it leaves Needs me and Agents' Needs you too, as the server's list would
        // (and the counts, which read the same mock store); the thread works on.
        if (!error) client.setQueryData<Decision[]>(decisionKeys.pending(), (prev) => prev?.filter((row) => row.id !== id));
        void client.invalidateQueries({ queryKey: threadKeys.all });
        return;
      }
      void client.invalidateQueries({ queryKey: threadKeys.detail(threadId) });
      void client.invalidateQueries({ queryKey: decisionKeys.all });
      void client.invalidateQueries({ queryKey: shellKeys.all });
    },
  });
}

// ---------- New thread ----------

export type ThreadImage = { uri: string; base64: string; filename: string; mediaType: string };

export type StartThreadInput = TurnSettings & { prompt: string; title: string | null; images: readonly ThreadImage[] };

const CreatedSchema = z.object({ thread: z.object({ id: z.string() }).loose() }).loose();

/**
 * Start a thread: make it, attach the images to it (a file tagged with the
 * thread goes to the computer with the turn), then send the first message.
 * If the message cannot start, the empty thread is removed again, as the web
 * does, so a retry does not leave a stray thread.
 */
export function useStartThread() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: StartThreadInput): Promise<{ threadId: string }> => {
      if (config.useMocks) return { threadId: mockAgents.liveThreadId };
      const created = await apiFetch('/api/agent/threads', {
        method: 'POST',
        body: { deviceId: input.deviceId, folder: input.folder, message: input.prompt, ...(input.title ? { title: input.title } : {}) },
        schema: CreatedSchema,
      });
      const threadId = created.thread.id;
      try {
        for (const image of input.images) {
          await apiFetch('/api/documents', {
            method: 'POST',
            body: { filename: image.filename, mediaType: image.mediaType, dataBase64: image.base64, tags: { taskIds: [threadId] } },
          });
        }
        await apiFetch('/api/agent/assign', { method: 'POST', body: { ...turnBody(input, input.prompt), taskId: threadId }, schema: AssignSchema });
      } catch (error) {
        await apiFetch(`/api/tasks/${threadId}`, { method: 'DELETE' }).catch(() => undefined);
        throw error;
      }
      return { threadId };
    },
    onSuccess: () => {
      if (!config.useMocks) void client.invalidateQueries({ queryKey: threadKeys.list() });
    },
  });
}
