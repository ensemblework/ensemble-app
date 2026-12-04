import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * Settings that live only on this phone (not on the account), saved with
 * expo-sqlite's key-value store so they survive restarts.
 *
 * - `showTerminalInThreads`: Settings → AI → "Show terminal in threads"
 *   (off by default). The Agents thread shows its Terminal tab only when on.
 *
 * Written by the More + Settings area (Settings screen); read by Agents.
 * Add a field only with a default, so older saved data still loads.
 */
type PhoneSettings = {
  showTerminalInThreads: boolean;
  setShowTerminalInThreads: (on: boolean) => void;
};

export const usePhoneSettings = create<PhoneSettings>()(
  persist(
    (set) => ({
      showTerminalInThreads: false,
      setShowTerminalInThreads: (on) => set({ showTerminalInThreads: on }),
    }),
    {
      name: 'ensemble.phone-settings',
      storage: createJSONStorage(() => Storage),
      version: 1,
    },
  ),
);
