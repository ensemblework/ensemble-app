import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * Whether Apple Pencil (or another pen) was used on a whiteboard on this device: the next board then opens
 * with the pen tool and Excalidraw's pen mode (a finger moves the board, the pen draws), as on the web.
 */
export const useWhiteboardPen = create<{ used: boolean; setUsed: () => void }>()(
  persist((set) => ({ used: false, setUsed: () => set({ used: true }) }), {
    name: 'ensemble.whiteboard.pen',
    storage: createJSONStorage(() => Storage),
    version: 1,
  }),
);
