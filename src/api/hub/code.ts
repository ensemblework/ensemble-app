import { useQuery } from '@tanstack/react-query';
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
 * Used by the New thread repository picker and the thread's terminal.
 */

type RelayCall = { method: 'GET' | 'POST' | 'PUT'; path: string; query?: Record<string, string>; body?: unknown };

export function codeRelay<T>(deviceId: string, call: RelayCall, schema: z.ZodType<T>, signal?: AbortSignal): Promise<T> {
  return apiFetch(`/api/devices/${deviceId}/code`, { method: 'POST', body: { method: call.method, path: call.path, query: call.query ?? {}, ...(call.body === undefined ? {} : { body: call.body }) }, schema, signal });
}

export const codeKeys = {
  all: ['code'] as const,
  allRepos: () => [...codeKeys.all, 'repos'] as const,
  repos: (deviceId: string) => [...codeKeys.allRepos(), deviceId] as const,
};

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
