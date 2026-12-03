import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

const TOKEN_KEY = 'ensemble.token';

type AuthState = {
  status: 'loading' | 'signed-out' | 'signed-in';
  /** Bearer key (`ens_…`). Kept in the iOS Keychain / Android Keystore only. */
  token: string | null;
  restore: () => Promise<void>;
  signIn: (token: string) => Promise<void>;
  signOut: () => void;
};

/**
 * Sign-in state.
 *
 * Today: paste a full-access key made in the Ensemble web app (Settings →
 * Editors). Next: the phone sign-in  (device flow with a `mobile` key, added to
 * the hub API in ensemblework/ensemble#489); see docs/SYSTEM_DESIGN.md,
 * section 4, "Stage 2". Sign out should also call `POST /api/cli/logout`.
 */
export const useAuth = create<AuthState>((set) => ({
  status: 'loading',
  token: null,
  restore: async () => {
    // No Keychain on the web preview (web is not a target; it is only for quick looks).
    if (process.env.EXPO_OS === 'web') return set({ token: null, status: 'signed-out' });
    try {
      const token = await SecureStore.getItemAsync(TOKEN_KEY);
      set({ token, status: token ? 'signed-in' : 'signed-out' });
    } catch {
      // Keychain unavailable (e.g. web preview): start signed out.
      set({ token: null, status: 'signed-out' });
    }
  },
  signIn: async (token) => {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    set({ token, status: 'signed-in' });
  },
  signOut: () => {
    void SecureStore.deleteItemAsync(TOKEN_KEY);
    set({ token: null, status: 'signed-out' });
  },
}));
