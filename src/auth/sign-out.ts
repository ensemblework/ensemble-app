import { useEffect } from 'react';

import { ApiError, apiFetch } from '@/api/client';
import { config } from '@/api/config';
import { clearDocumentCache } from '@/api/hub/documents';
import { forgetUnsentDrawings } from '@/api/hub/drawing-outbox-store';
import { queryClient } from '@/api/query-client';

import { useAuth } from './auth-store';

/**
 * Sign out from the phone.
 *
 * A key the phone sign-in made (`kind: 'phone'`) is revoked on the server
 * first (`POST /api/cli/logout` with the key, 204; ensemblework/ensemble
 * `routes/cli-auth.ts`); a 401 means it was already revoked (for example from
 * the web, Settings, Connections, Signed-in phones), which is fine. A pasted
 * key is only forgotten here: it may be in use elsewhere, and is deleted on
 * the web (Settings, Editors).
 *
 * If the revoke fails this throws `SignOutError` and keeps the key, so the
 * person can try again or choose `forgetOnThisPhone()`.
 * Paired computers keep their own keys either way.
 */
export async function signOutAndRevoke(): Promise<void> {
  if (!config.useMocks && useAuth.getState().kind === 'phone') {
    try {
      await apiFetch('/api/cli/logout', { method: 'POST' });
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw new SignOutError(error);
    }
  }
  await forgetOnThisPhone();
}

/** Why the revoke failed, in words for the sign-out sheet. */
export class SignOutError extends Error {
  constructor(cause: unknown) {
    super(
      cause instanceof ApiError
        ? `Ensemble couldn't sign this phone out (${cause.status}), so its key is still active.`
        : "Couldn't reach Ensemble, so this phone's key is still active.",
    );
    this.name = 'SignOutError';
  }
}

/**
 * Forget the key and the account's data on this phone, without the server. Unsent whiteboard changes go too, every
 * account's on this phone: signing out on purpose leaves nothing drawn here behind (a 401 keeps them for the
 * account's next sign-in).
 */
export async function forgetOnThisPhone(): Promise<void> {
  await useAuth.getState().signOut();
  forgetAccountData();
  await forgetUnsentDrawings();
}

/** The account's cached answers and downloaded files. */
function forgetAccountData(): void {
  queryClient.clear();
  clearDocumentCache();
}

/**
 * Forget the account's data whenever the phone signs out, including the
 * sign-out a `401` causes when the key was revoked on the web. Mounted once in
 * the root layout.
 */
export function useForgetDataOnSignOut(): void {
  useEffect(
    () =>
      useAuth.subscribe((state, previous) => {
        if (previous.status === 'signed-in' && state.status === 'signed-out') forgetAccountData();
      }),
    [],
  );
}
