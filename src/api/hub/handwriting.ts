import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockHandwriting } from '@/mocks/handwriting';
import { validateStyleProfile, type StyleProfile } from '@/vendor/drawing';

import { apiFetch } from '../client';
import { config } from '../config';

/**
 * Settings › Handwriting, as the web's (apps/hub-web/components/handwriting): the account's consent ("Let Ensemble's
 * AI read and learn my handwriting"), the style profile Teach my handwriting saves (the letters taught, pen habits,
 * how they draw diagrams), learning from their notes and diagrams, and deleting it all. Server, in
 * ensemblework/ensemble: `routes/drawing-style.ts` (`GET`/`PUT`/`DELETE /api/drawings/style`, `POST …/learn`, the
 * person's page or their phone only) and `routes/auth.ts` (`PATCH /api/auth/me {handwritingAi}`: the phone takes it
 * once hub #580 is live). The profile is checked with the web's own `validateStyleProfile` (vendored).
 */

const LearningSchema = z
  .object({
    last: z.object({ at: z.string(), strokes: z.number(), read: z.number(), words: z.array(z.string()), habits: z.array(z.string()) }).loose().nullable(),
    after: z.string().nullable(),
    learned: z.array(z.string()),
    attempt: z.object({ status: z.string(), at: z.string(), why: z.string().optional() }).loose().nullable(),
    running: z.boolean(),
    diagrams: z.object({ at: z.string(), read: z.number(), changed: z.array(z.string()) }).loose().nullable().optional(),
  })
  .loose();
export type Learning = z.infer<typeof LearningSchema>;

const StyleViewSchema = z
  .object({ profile: z.unknown().nullable(), version: z.number(), glyphCount: z.number(), updatedAt: z.string().nullable(), learning: LearningSchema.optional() })
  .loose();

/** `GET /api/drawings/style`: the person's profile (checked, or null), the version a save replaces, and learning. */
export type HandwritingView = { profile: StyleProfile | null; version: number; glyphCount: number; updatedAt: string | null; learning: Learning | null };

function viewOf(raw: z.infer<typeof StyleViewSchema>): HandwritingView {
  const checked = raw.profile ? validateStyleProfile(raw.profile) : null;
  return { profile: checked?.ok ? checked.profile : null, version: raw.version, glyphCount: raw.glyphCount, updatedAt: raw.updatedAt, learning: raw.learning ?? null };
}

export const handwritingKeys = {
  all: ['handwriting'] as const,
  style: () => [...handwritingKeys.all, 'style'] as const,
  consent: () => [...handwritingKeys.all, 'consent'] as const,
};

/** The consent switch, as `/api/auth/me` says it. */
export function useHandwritingConsent() {
  return useQuery({
    queryKey: handwritingKeys.consent(),
    queryFn: ({ signal }) =>
      config.useMocks
        ? Promise.resolve(mockHandwriting.consent)
        : apiFetch('/api/auth/me', { schema: z.object({ user: z.object({ handwritingAi: z.boolean().optional() }).loose() }).loose(), signal }).then((answer) => answer.user.handwritingAi === true),
  });
}

/** The person's handwriting; read again every 2 s while a learning pass runs, so its outcome shows when it ends. */
export function useHandwriting(enabled = true) {
  return useQuery({
    queryKey: handwritingKeys.style(),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockHandwriting.view()) : apiFetch('/api/drawings/style', { schema: StyleViewSchema, signal }).then(viewOf)),
    enabled,
    refetchInterval: (query) => (query.state.data?.learning?.running ? 2_000 : false),
  });
}

export function useSetHandwritingConsent() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (on: boolean) => {
      if (config.useMocks) return mockHandwriting.setConsent(on);
      const answer = await apiFetch('/api/auth/me', { method: 'PATCH', body: { handwritingAi: on }, schema: z.object({ user: z.object({ handwritingAi: z.boolean().optional() }).loose() }).loose() });
      return answer.user.handwritingAi === true;
    },
    onSuccess: (on) => client.setQueryData(handwritingKeys.consent(), on),
    // Off deletes the taught hand and what was read: the profile is read again.
    onSettled: () => client.invalidateQueries({ queryKey: handwritingKeys.all }),
  });
}

/** Saves the profile over the version it was read at; a 409 means it changed elsewhere (the web, another device). */
export function useSaveHandwriting() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ profile, version }: { profile: StyleProfile; version: number }) =>
      config.useMocks ? mockHandwriting.save(profile, version) : viewOf(await apiFetch('/api/drawings/style', { method: 'PUT', body: { profile, version }, schema: StyleViewSchema })),
    onSuccess: (view) => client.setQueryData<HandwritingView>(handwritingKeys.style(), (old) => ({ ...view, learning: view.learning ?? old?.learning ?? null })),
  });
}

export function useDeleteHandwriting() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (config.useMocks) return mockHandwriting.remove();
      await apiFetch('/api/drawings/style', { method: 'DELETE' });
    },
    onSettled: () => client.invalidateQueries({ queryKey: handwritingKeys.style() }),
  });
}

/** Learn now: a pass over the person's notes and diagrams, in the background (`running` until it ends). */
export function useLearnHandwriting() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      config.useMocks
        ? mockHandwriting.learn()
        : apiFetch('/api/drawings/style/learn', { method: 'POST', schema: StyleViewSchema.extend({ startedAt: z.string().optional() }) }).then((raw) => ({ ...viewOf(raw), startedAt: raw.startedAt ?? new Date().toISOString() })),
    onSuccess: ({ startedAt: _startedAt, ...view }) => client.setQueryData(handwritingKeys.style(), view),
  });
}
