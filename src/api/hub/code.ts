import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { ApiError, apiFetch } from '../client';
import { config } from '../config';
import { mockAgents } from '@/mocks/agents';

/**
 * The Code relay: one call to the paired computer's own Code API, through
 * `POST /api/devices/:id/code {method, path, query, body}`
 * (`apps/hub-api/src/devices/code-routes.ts`; the computer side is
 * `apps/hub-api/src/routes/code.ts`). The hub answers with the computer's own
 * status and body. Only a browser session or a phone (`mobile`) key may call
 * it; a pasted `full` key gets 403.
 *
 * Used by Changes review (reviews, diff, per-change accept / reject, accept,
 * push), the New thread repository picker, and the thread's terminal.
 */

type RelayCall = { method: 'GET' | 'POST' | 'PUT'; path: string; query?: Record<string, string>; body?: unknown };

export function codeRelay<T>(deviceId: string, call: RelayCall, schema: z.ZodType<T>, signal?: AbortSignal): Promise<T> {
  return apiFetch(`/api/devices/${deviceId}/code`, { method: 'POST', body: { method: call.method, path: call.path, query: call.query ?? {}, ...(call.body === undefined ? {} : { body: call.body }) }, schema, signal });
}

// ---------- Reviews and diffs ----------

export const ReviewFileSchema = z
  .object({
    path: z.string(),
    /** A added, M modified, D deleted, R renamed, U untracked (new and not yet added). */
    status: z.string(),
    added: z.number(),
    removed: z.number(),
    binary: z.boolean().optional(),
  })
  .loose();
export type ReviewFile = z.infer<typeof ReviewFileSchema>;

const DecisionRowSchema = z.object({ path: z.string(), chunkKey: z.string(), decision: z.string() }).loose();
export type HunkDecision = z.infer<typeof DecisionRowSchema>;

export const ReviewSourceSchema = z
  .object({
    review: z
      .object({
        id: z.string(),
        completedAt: z.string().nullable().optional(),
        /** The run worked in a folder outside Ensemble's workspace: accepting keeps the files and commits nothing. */
        outside: z.boolean().optional(),
        runBranch: z.boolean().optional(),
        /** The run's branch has commits to push and somewhere to push them. */
        canPush: z.boolean().optional(),
      })
      .loose(),
    repo: z.string().nullable().optional(),
    branch: z.string().nullable().optional(),
    title: z.string().nullable().optional(),
    files: z.array(ReviewFileSchema),
    decisions: z.array(DecisionRowSchema).default([]),
  })
  .loose();
export type ReviewSource = z.infer<typeof ReviewSourceSchema>;

const DiffLineSchema = z.object({ type: z.enum(['context', 'add', 'del']), text: z.string(), oldNo: z.number().nullable(), newNo: z.number().nullable() }).loose();
const HunkSchema = z
  .object({
    key: z.string(),
    oldStart: z.number(),
    newStart: z.number(),
    lines: z.array(DiffLineSchema),
  })
  .loose();
export type ReviewHunk = z.infer<typeof HunkSchema>;

export const FileDiffSchema = z
  .object({
    diff: z.object({ path: z.string(), hunks: z.array(HunkSchema), isNew: z.boolean().optional(), binary: z.boolean().optional() }).loose(),
    decisions: z.array(DecisionRowSchema).default([]),
  })
  .loose();
export type FileDiff = z.infer<typeof FileDiffSchema>;

export const codeKeys = {
  all: ['code'] as const,
  source: (deviceId: string, reviewId: string) => [...codeKeys.all, 'source', deviceId, reviewId] as const,
  diff: (deviceId: string, reviewId: string, path: string) => [...codeKeys.all, 'diff', deviceId, reviewId, path] as const,
  allRepos: () => [...codeKeys.all, 'repos'] as const,
  repos: (deviceId: string) => [...codeKeys.allRepos(), deviceId] as const,
};

/** The files a run changed, as its computer sees them now, with the per-change decisions so far. */
export function useReviewSource(deviceId: string | null, reviewId: string | null) {
  return useQuery({
    queryKey: codeKeys.source(deviceId ?? '', reviewId ?? ''),
    enabled: Boolean(deviceId && reviewId),
    queryFn: ({ signal }) =>
      config.useMocks
        ? Promise.resolve(mockAgents.reviewSource)
        : codeRelay(deviceId!, { method: 'GET', path: '/api/code/source', query: { review: reviewId! } }, ReviewSourceSchema, signal),
  });
}

function fetchFileDiff(deviceId: string, reviewId: string, file: ReviewFile, signal?: AbortSignal): Promise<FileDiff> {
  if (config.useMocks) return Promise.resolve(mockAgents.fileDiff(file.path));
  return codeRelay(deviceId, { method: 'GET', path: '/api/code/diff', query: { review: reviewId, path: file.path, untracked: file.status === 'U' ? 'true' : 'false' } }, FileDiffSchema, signal);
}

/** The hunks of every opened file in Changes review, each read on its own. */
export function useFileDiffs(deviceId: string | null, reviewId: string | null, files: readonly ReviewFile[]) {
  return useQueries({
    queries: files.map((file) => ({
      queryKey: codeKeys.diff(deviceId ?? '', reviewId ?? '', file.path),
      enabled: Boolean(deviceId && reviewId),
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchFileDiff(deviceId!, reviewId!, file, signal),
    })),
  });
}

const OkSchema = z.object({ ok: z.boolean().optional() }).loose();

export type HunkChoice = { path: string; key: string; untracked: boolean; decision: 'accepted' | 'rejected' };

/**
 * Accept or reject one change. Rejecting puts the old lines back on the
 * computer: a review action, not an edit. The decision shows at once and
 * rolls back if the computer refuses.
 */
export function useDecideHunk(deviceId: string, reviewId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (choice: HunkChoice) =>
      config.useMocks
        ? Promise.resolve({ ok: true })
        : codeRelay(deviceId, { method: 'POST', path: '/api/code/decide', body: { review: reviewId, path: choice.path, key: choice.key, untracked: choice.untracked, decision: choice.decision } }, OkSchema),
    onMutate: async (choice) => {
      const key = codeKeys.diff(deviceId, reviewId, choice.path);
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<FileDiff>(key);
      if (before) {
        const decisions = [...before.decisions.filter((row) => row.chunkKey !== choice.key), { path: choice.path, chunkKey: choice.key, decision: choice.decision }];
        client.setQueryData<FileDiff>(key, { ...before, decisions });
      }
      return { before, key };
    },
    onError: (_error, _choice, context) => {
      if (context?.before) client.setQueryData(context.key, context.before);
    },
    onSettled: (_data, _error, choice) => {
      // A rejected change rewrites the file on the computer; read the diff and the totals again.
      if (!config.useMocks) {
        void client.invalidateQueries({ queryKey: codeKeys.diff(deviceId, reviewId, choice.path) });
        void client.invalidateQueries({ queryKey: codeKeys.source(deviceId, reviewId) });
      }
    },
  });
}

const AcceptSchema = z.object({ ok: z.boolean().optional(), commit: z.string().nullable().optional(), branch: z.string().nullable().optional(), pushable: z.boolean().optional() }).loose();
const PushSchema = z.object({ ok: z.boolean().optional(), branch: z.string().nullable().optional() }).loose();

/** Keep what is on disk now: committed on the run's branch by the computer. */
export function useAcceptReview(deviceId: string, reviewId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      config.useMocks
        ? Promise.resolve({ ok: true, commit: 'dca4b19', branch: 'feat/board-columns', pushable: true })
        : codeRelay(deviceId, { method: 'POST', path: `/api/code/reviews/${reviewId}/accept`, body: {} }, AcceptSchema),
    onSettled: () => client.invalidateQueries({ queryKey: codeKeys.source(deviceId, reviewId) }),
  });
}

/** Push the run's branch with the person's own sign-in on the computer (after Accept all, or to try a failed push again). */
export function usePushReview(deviceId: string, reviewId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      config.useMocks ? Promise.resolve({ ok: true, branch: 'feat/board-columns' }) : codeRelay(deviceId, { method: 'POST', path: `/api/code/reviews/${reviewId}/push`, body: {} }, PushSchema),
    onSettled: () => client.invalidateQueries({ queryKey: codeKeys.source(deviceId, reviewId) }),
  });
}

// ---------- Repositories on a computer (New thread) ----------

const RepoDetailSchema = z.object({ path: z.string(), name: z.string().optional(), kind: z.string().optional(), branch: z.string().nullable().optional() }).loose();
const ReposSchema = z.object({ repos: z.array(z.string()).default([]), details: z.array(RepoDetailSchema).optional() }).loose();

export type Repo = { path: string; name: string; branch: string | null };

/** "~/code/ensemble" → "ensemble". */
export function repoName(path: string): string {
  const parts = path.replace(/[\\/]+$/, '').split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

/** The folders a new thread can work in on that computer (a run's own checkout is left out, as on the web). */
export function useRepos(deviceId: string | null) {
  return useQuery({
    queryKey: codeKeys.repos(deviceId ?? ''),
    enabled: Boolean(deviceId),
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<Repo[]> => {
      if (config.useMocks) return mockAgents.repos;
      const answer = await codeRelay(deviceId!, { method: 'GET', path: '/api/code/repos' }, ReposSchema, signal);
      if (answer.details?.length) {
        return answer.details.filter((row) => row.kind !== 'run').map((row) => ({ path: row.path, name: row.name || repoName(row.path), branch: row.branch ?? null }));
      }
      return answer.repos.map((path) => ({ path, name: repoName(path), branch: null }));
    },
  });
}

// ---------- Terminal on the computer (behind Settings → Show terminal in threads) ----------

const TerminalRunSchema = z.object({ runId: z.string().optional(), confirm: z.unknown().optional() }).loose();
const TerminalOutputSchema = z
  .object({
    chunks: z.array(z.object({ seq: z.number(), text: z.string() }).loose()).default([]),
    done: z.boolean().default(false),
    exitCode: z.number().nullable().optional(),
  })
  .loose();
export type TerminalOutput = z.infer<typeof TerminalOutputSchema>;

/**
 * Start one command line in a folder on the computer. A command the
 * computer wants the person to confirm first answers 428: the caller asks,
 * then sends it again with `confirmed`.
 */
export async function startTerminalCommand(deviceId: string, cwd: string | null, line: string, confirmed = false): Promise<{ runId: string } | { confirm: true }> {
  if (config.useMocks) return { runId: `mock-${Date.now()}` };
  try {
    const answer = await apiFetch(`/api/devices/${deviceId}/terminal`, { method: 'POST', body: { op: 'run', line, confirmed, ...(cwd ? { cwd } : {}) }, schema: TerminalRunSchema });
    if (!answer.runId) throw new Error('The computer did not start the command.');
    return { runId: answer.runId };
  } catch (error) {
    if (error instanceof ApiError && error.status === 428) return { confirm: true };
    throw error;
  }
}

/** Stop the running command (the terminal's Ctrl+C). */
export function killTerminalCommand(deviceId: string, runId: string): Promise<unknown> {
  if (config.useMocks) return Promise.resolve(undefined);
  return apiFetch(`/api/devices/${deviceId}/terminal`, { method: 'POST', body: { op: 'kill', runId } });
}

/** The next output of a command: the server holds the call for up to 20 s until there is more. */
export function terminalOutput(deviceId: string, runId: string, after: number, signal?: AbortSignal): Promise<TerminalOutput> {
  if (config.useMocks) return Promise.resolve(mockAgents.terminalOutput(runId));
  return apiFetch(`/api/devices/${deviceId}/terminal/output?run=${encodeURIComponent(runId)}&after=${after}`, { schema: TerminalOutputSchema, signal });
}
