import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useModuleOn } from '@/api/hub/shell';
import type { InkEraserMode, InkEraserSize } from '@/dom/page-editor/commands';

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
  /** The eraser's size (the web's per-device `eraserSize`): how far it reaches on screen, Medium by default. */
  eraserSize: InkEraserSize;
  setEraserSize: (size: InkEraserSize) => void;
  /**
   * The pen bar's second row, the tool in hand's options (its widths and colours, the eraser's sizes and ways), as
   * GoodNotes shows them: shown by default; the bar's colour button folds it away and brings it back.
   */
  toolOptions: boolean;
  setToolOptions: (shown: boolean) => void;
  /** The whiteboard's eraser (the web's two): Excalidraw's own, which removes whole objects, or the pixel eraser. */
  boardEraser: 'object' | 'pixel';
  setBoardEraser: (kind: 'object' | 'pixel') => void;
  /**
   * Pencil only (on by default): once a pen has been used on this device, only the pen draws, in Draw too, and a
   * finger scrolls and taps. Off, a finger draws as well while Draw is on (on a phone's board, Draw always takes it).
   */
  pencilOnly: boolean;
  setPencilOnly: (on: boolean) => void;
  /** A pen (Apple Pencil, a stylus) has drawn on this device: Pencil only applies, and its switch shows. */
  penSeen: boolean;
  markPenSeen: () => void;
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
      eraserSize: 'medium',
      setEraserSize: (eraserSize) => set({ eraserSize }),
      toolOptions: true,
      setToolOptions: (toolOptions) => set({ toolOptions }),
      boardEraser: 'object',
      setBoardEraser: (boardEraser) => set({ boardEraser }),
      pencilOnly: true,
      setPencilOnly: (pencilOnly) => set({ pencilOnly }),
      penSeen: false,
      markPenSeen: () => set((state) => (state.penSeen ? state : { penSeen: true })),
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

/**
 * This device's pen as an ink surface needs it: Pencil only and whether a pen was seen here, and the call that
 * remembers a pen the surface reports (`state.penSeen`).
 */
export function useDevicePen(): { pencilOnly: boolean; penSeen: boolean } {
  const pencilOnly = useDeviceDrawingTools((state) => state.pencilOnly);
  const penSeen = useDeviceDrawingTools((state) => state.penSeen);
  return { pencilOnly, penSeen };
}

/** A surface reported a pen: remembered on this device from now on. */
export function noteDevicePen(seen: boolean | undefined): void {
  if (seen) useDeviceDrawingTools.getState().markPenSeen();
}
