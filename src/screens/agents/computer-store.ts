import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Device } from '@/api/hub/devices';

/**
 * The computer Agents home shows and New thread starts on, picked with the
 * capsule next to the title. Saved on this phone. When nothing is picked yet,
 * or the picked computer is gone, the first online computer stands in.
 */
type ComputerChoice = { deviceId: string | null; pick: (id: string) => void };

export const useComputerChoice = create<ComputerChoice>()(
  persist((set) => ({ deviceId: null, pick: (id) => set({ deviceId: id }) }), {
    name: 'ensemble.agents.computer',
    storage: createJSONStorage(() => Storage),
    version: 1,
  }),
);

export function chosenComputer(devices: readonly Device[] | undefined, deviceId: string | null): Device | null {
  if (!devices?.length) return null;
  return devices.find((device) => device.id === deviceId) ?? devices.find((device) => device.online) ?? devices[0] ?? null;
}
