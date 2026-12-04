import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

import { config } from '@/api/config';

const TOKEN_KEY = 'ensemble.token';
const KIND_KEY = 'ensemble.token-kind';

/**
 * Where the key came from. `phone`: the phone sign-in made it for this phone,
 * so signing out revokes it. `pasted`: a key made on the web (Settings,
 * Editors) that may also be used elsewhere, so signing out only forgets it here.
 */
export type KeyKind = 'phone' | 'pasted';

type AuthState = {
  status: 'loading' | 'signed-out' | 'signed-in';
  /**
   * Bearer key (`ens_…`). Kept in the iOS Keychain / Android Keystore only,
   * never in logs, storage or the screen. `null` in mock mode.
   */
  token: string | null;
  kind: KeyKind | null;
  restore: () => Promise<void>;
  /**
   * Keep a new key: written to the Keychain at once, so a key the server
   * already made is never lost. The app opens only on `finishSignIn()`, so the
   * sign-in screen can show "Signed in" first.
   */
  keepToken: (token: string, kind: KeyKind) => Promise<void>;
  /** Open the app with the kept key. */
  finishSignIn: () => void;
  /** Keep the key and open the app at once (paste a key). */
  signIn: (token: string, kind: KeyKind) => Promise<void>;
  /**
   * Forget the key on this phone (the app shows sign-in at once; the promise
   * ends when the Keychain entry is gone). Does not revoke it: the Sign out
   * button uses `signOutAndRevoke` in `src/auth/sign-out.ts`. A `401` calls this.
   */
  signOut: () => Promise<void>;
};

async function deleteKey(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(KIND_KEY);
}

/**
 * Sign-in state. The phone signs in with the device flow (a `mobile` key,
 * docs/SYSTEM_DESIGN.md section 4, "Stage 2"; `use-device-sign-in.ts`), or
 * with a pasted full-access key as the fallback.
 *
 * Mock mode (`EXPO_PUBLIC_USE_MOCKS=1`) starts signed in with no key, and
 * signing out and in again steps through the screens without the Keychain.
 */
export const useAuth = create<AuthState>((set, get) => ({
  status: 'loading',
  token: null,
  kind: null,
  restore: async () => {
    if (config.useMocks) return set({ token: null, kind: 'phone', status: 'signed-in' });
    // No Keychain on the web preview (web is not a target; it is only for quick looks).
    if (process.env.EXPO_OS === 'web') return set({ token: null, kind: null, status: 'signed-out' });
    try {
      const token = await SecureStore.getItemAsync(TOKEN_KEY);
      const stored = token ? await SecureStore.getItemAsync(KIND_KEY) : null;
      // Keys kept before the kind was saved were pasted.
      set({ token, kind: token ? (stored === 'phone' ? 'phone' : 'pasted') : null, status: token ? 'signed-in' : 'signed-out' });
    } catch {
      set({ token: null, kind: null, status: 'signed-out' });
    }
  },
  keepToken: async (token, kind) => {
    if (!config.useMocks) {
      await SecureStore.setItemAsync(TOKEN_KEY, token);
      await SecureStore.setItemAsync(KIND_KEY, kind);
    }
    set({ token: config.useMocks ? null : token, kind });
  },
  finishSignIn: () => {
    if (config.useMocks || get().token) set({ status: 'signed-in' });
  },
  signIn: async (token, kind) => {
    await get().keepToken(token, kind);
    get().finishSignIn();
  },
  signOut: async () => {
    set({ token: null, kind: null, status: 'signed-out' });
    if (config.useMocks) return;
    try {
      await deleteKey();
    } catch {
      // One more try; a key left behind would sign the phone in again on the next launch.
      await deleteKey().catch(() => undefined);
    }
  },
}));
