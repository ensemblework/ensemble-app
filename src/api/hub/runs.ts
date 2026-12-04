import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockJobLogs, mockRunDetails, mockRuns } from '@/mocks/more';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * Runs: every agent run on the account, newest first.
 * Server (ensemblework/ensemble, `apps/hub-api/src/routes/runs.ts`):
 * `GET /api/runs?take&skip` → `{ total, runs }`, `GET /api/runs/:id` → `{ run, job }`;
 * `GET /api/agent/jobs/:id/logs` (`routes/agents.ts`) → `{ chunks }`;
 * stop is `POST /api/agent/jobs/:jobId/stop` (there is no run stop).
 * The `runs` module must be on for the account, otherwise these are 404.
 */

const OutcomeSchema = z.enum(['success', 'failed', 'cancelled', 'needs_info', 'waiting_approval']);
const JobStatusSchema = z.enum(['queued', 'claimed', 'running', 'stopping', 'waiting_approval', 'blocked', 'succeeded', 'failed', 'cancelled', 'interrupted']);

export const RunSchema = z
  .object({
    id: z.string(),
    taskId: z.string().nullable().optional(),
    /** The task's title. */
    title: z.string(),
    worker: z.string().optional(),
    outcome: OutcomeSchema.nullable().catch(null),
    error: z.string().nullable().optional(),
    model: z.string().nullable().optional(),
    engineName: z.string().nullable().optional(),
    /** `device` (a paired computer), `server` (Ensemble's own), `local`. */
    where: z.string().nullable().optional(),
    deviceName: z.string().nullable().optional(),
    jobId: z.string().nullable().optional(),
    jobStatus: JobStatusSchema.nullable().catch(null).optional(),
    startedAt: z.string(),
    endedAt: z.string().nullable(),
  })
  .loose();
export type Run = z.infer<typeof RunSchema>;

const RunPageSchema = z.object({ total: z.number(), runs: z.array(RunSchema) }).loose();
export type RunPage = z.infer<typeof RunPageSchema>;

const RunStepSchema = z
  .object({
    id: z.string(),
    index: z.number(),
    title: z.string(),
    status: z.string(),
    error: z.string().nullable().optional(),
  })
  .loose();
export type RunStep = z.infer<typeof RunStepSchema>;

const JobSchema = z
  .object({
    id: z.string(),
    status: z.string(),
    engineName: z.string().nullable().optional(),
    model: z.string().nullable().optional(),
    modelUsed: z.string().nullable().optional(),
    where: z.string().nullable().optional(),
    deviceName: z.string().nullable().optional(),
    folder: z.string().nullable().optional(),
    repoUrl: z.string().nullable().optional(),
    branch: z.string().nullable().optional(),
    files: z.array(z.object({ path: z.string(), added: z.number(), removed: z.number() }).loose()).catch([]),
    results: z.array(z.object({ kind: z.string(), url: z.string() }).loose()).catch([]),
    startedAt: z.string().nullable().optional(),
    finishedAt: z.string().nullable().optional(),
  })
  .loose();
export type Job = z.infer<typeof JobSchema>;

/**
 * `GET /api/runs/:id` sends the run's own row: its title is `task.title`, and
 * the agent, where it ran and the job's status are on `job`. `toRunDetail`
 * turns that into the same `Run` shape the list uses.
 */
const RunDetailResponseSchema = z
  .object({
    run: z
      .object({
        id: z.string(),
        task: z.object({ id: z.string(), title: z.string() }).loose().nullable().optional(),
        outcome: OutcomeSchema.nullable().catch(null),
        error: z.string().nullable().optional(),
        requestedModel: z.string().nullable().optional(),
        startedAt: z.string(),
        endedAt: z.string().nullable(),
        steps: z.array(RunStepSchema).catch([]),
      })
      .loose(),
    job: JobSchema.nullable(),
  })
  .loose();
export type RunDetailResponse = z.infer<typeof RunDetailResponseSchema>;

export type RunDetail = { run: Run & { steps: RunStep[] }; job: Job | null };

export function toRunDetail({ run, job }: RunDetailResponse): RunDetail {
  const jobStatus = JobStatusSchema.safeParse(job?.status);
  return {
    run: {
      id: run.id,
      taskId: run.task?.id ?? null,
      title: run.task?.title ?? 'Run',
      outcome: run.outcome,
      error: run.error ?? null,
      model: job?.modelUsed ?? job?.model ?? run.requestedModel ?? null,
      engineName: job?.engineName ?? null,
      where: job?.where ?? null,
      deviceName: job?.deviceName ?? null,
      jobId: job?.id ?? null,
      jobStatus: jobStatus.success ? jobStatus.data : null,
      startedAt: run.startedAt,
      endedAt: run.endedAt,
      steps: run.steps,
    },
    job,
  };
}

const LogChunkSchema = z.object({ seqFrom: z.number(), seqTo: z.number(), text: z.string(), at: z.string() }).loose();
const LogsSchema = z.object({ chunks: z.array(LogChunkSchema) }).loose();
export type LogChunk = z.infer<typeof LogChunkSchema>;

export const runKeys = {
  all: ['runs'] as const,
  list: () => [...runKeys.all, 'list'] as const,
  detail: (id: string) => [...runKeys.all, 'detail', id] as const,
  logs: (jobId: string) => [...runKeys.all, 'logs', jobId] as const,
};

const PAGE = 30;

export function useRuns() {
  return useInfiniteQuery({
    queryKey: runKeys.list(),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      config.useMocks
        ? Promise.resolve<RunPage>({ total: mockRuns.length, runs: pageParam === 0 ? mockRuns : [] })
        : apiFetch(`/api/runs?take=${PAGE}&skip=${pageParam}`, { schema: RunPageSchema, signal }),
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((sum, page) => sum + page.runs.length, 0);
      return last.runs.length > 0 && loaded < last.total ? loaded : undefined;
    },
  });
}

export function useRun(id: string) {
  return useQuery({
    queryKey: runKeys.detail(id),
    queryFn: ({ signal }) => {
      if (config.useMocks) {
        const found = mockRunDetails[id];
        return found ? Promise.resolve(toRunDetail(found)) : Promise.reject(new Error('Run not found.'));
      }
      return apiFetch(`/api/runs/${encodeURIComponent(id)}`, { schema: RunDetailResponseSchema, signal }).then(toRunDetail);
    },
    // A live run refreshes on `workspace` events; this catches a missed one.
    refetchInterval: (query) => (!config.useMocks && query.state.data && isLive(query.state.data.run) ? 10_000 : false),
  });
}

/** The latest 200 log chunks of a run's job. */
export function useJobLogs(jobId: string | null | undefined, live: boolean) {
  return useQuery({
    queryKey: runKeys.logs(jobId ?? ''),
    enabled: Boolean(jobId),
    queryFn: ({ signal }) =>
      config.useMocks
        ? Promise.resolve(mockJobLogs[jobId ?? ''] ?? [])
        : apiFetch(`/api/agent/jobs/${encodeURIComponent(jobId ?? '')}/logs`, { schema: LogsSchema, signal }).then((r) => r.chunks),
    refetchInterval: live && !config.useMocks ? 5_000 : false,
  });
}

/** Stop a run that is still going (its job). */
export function useStopRun() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ jobId }: { runId: string; jobId: string }) =>
      config.useMocks ? Promise.resolve(undefined) : apiFetch(`/api/agent/jobs/${encodeURIComponent(jobId)}/stop`, { method: 'POST', body: {} }),
    onSettled: (_data, _error, { runId }) => {
      void client.invalidateQueries({ queryKey: runKeys.detail(runId) });
      void client.invalidateQueries({ queryKey: runKeys.list() });
    },
  });
}

/** A run that has not finished. */
export function isLive(run: Pick<Run, 'outcome' | 'jobStatus' | 'endedAt'>): boolean {
  if (run.outcome) return false;
  if (run.jobStatus) return ['queued', 'claimed', 'running', 'stopping'].includes(run.jobStatus);
  return !run.endedAt;
}
