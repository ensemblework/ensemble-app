import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useModuleOn } from '@/api/hub/shell';
import type { InkEraserMode } from '@/dom/page-editor/commands';

/**
 * Pen and drawing tools on this device (docs/SYSTEM_DESIGN.md §3, "Drawing tools on this device"), as the web's
 * `lib/drawing-tools.ts`. One account draws on an iPad and only reads on a phone, so the switch is the device's,
 * kept in the app's key-value store and never sent to the server. On by default. Off hides every way to start ink
 * here (Draw, the ink tool rows, a pen drawing by itself, writing spaces, Annotate, diagram ink, Settings ›
 * Handwriting and Teach): ink made on other devices still shows, its pages keep working, and the assistant can
 * still write or draw like the person. The Whiteboard stays reachable from All tools.
 */
type DrawingToolsState = {
  on: boolean;
  setOn: (on: boolean) => void;
  /**
   * "Pencil types text here" on pages (an iPad's Scribble writes typed text instead of ink), the web's per-device
   * choice: off by default, so a pen draws and the text under it is locked.
   */
  pencilTypes: boolean;
  setPencilTypes: (on: boolean) => void;
  /** The eraser's way (the web's per-device `eraseMode`): whole strokes by default, or the parts of strokes under it. */
  eraseMode: InkEraserMode;
  setEraseMode: (mode: InkEraserMode) => void;
  /** The whiteboard's eraser (the web's two): Excalidraw's own, which removes whole objects, or the pixel eraser. */
  boardEraser: 'object' | 'pixel';
  setBoardEraser: (kind: 'object' | 'pixel') => void;
};

export const useDeviceDrawingTools = create<DrawingToolsState>()(
  persist(
    (set) => ({
      on: true,
      setOn: (on) => set({ on }),
      pencilTypes: false,
      setPencilTypes: (pencilTypes) => set({ pencilTypes }),
      eraseMode: 'stroke',
      setEraseMode: (eraseMode) => set({ eraseMode }),
      boardEraser: 'object',
      setBoardEraser: (boardEraser) => set({ boardEraser }),
    }),
    {
      name: 'ensemble.drawing-tools',
      storage: createJSONStorage(() => Storage),
      version: 1,
    },
  ),
);

/** This device's switch alone. */
export function useDeviceDrawingToolsOn(): boolean {
  return useDeviceDrawingTools((state) => state.on);
}

/** Turns this device's pen and drawing tools on or off (Settings, the tool row's menu and its Undo). */
export function setDeviceDrawingTools(on: boolean): void {
  useDeviceDrawingTools.getState().setOn(on);
}

/**
 * Whether drawing can start on this device: the space has the drawings module and this device's switch is on.
 * Showing ink follows the module alone (`useModuleOn('drawings')`).
 */
export function useDrawingTools(): boolean {
  const drawings = useModuleOn('drawings');
  const device = useDeviceDrawingToolsOn();
  return drawings && device;
}
