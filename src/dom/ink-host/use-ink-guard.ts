import './ink-host.css';

import { useEffect, useSyncExternalStore } from 'react';

import type { InkEraserSize } from '@/dom/page-editor/commands';
import type { InkMode } from '@/vendor/ink';
import { useInkContext } from '@/vendor/ink/context';

import { attachLiveColour, attachPalmGuard, fingerDrawsFor } from './pen-input';

/**
 * This device's pen choices on an ink surface (pages, Annotate, diagrams), inside `InkLayer.Root`: Pencil only, the
 * pen seen on this device (kept natively, so a new web view knows it from the first touch), the eraser's size (kept
 * natively too), palm rejection, and the stroke in progress kept in its own colour (`pen-input.ts`). The eraser's
 * circle is styled in `ink-host.css`.
 */
export function useInkGuard({ mode, pencilOnly = true, penSeen = false, eraserSize = 'medium' }: { mode: InkMode; pencilOnly?: boolean; penSeen?: boolean; eraserSize?: InkEraserSize }): void {
  const { store, actions } = useInkContext();
  const { setEraserSize } = actions;
  useEffect(() => {
    setEraserSize(eraserSize);
  }, [eraserSize, setEraserSize]);
  useEffect(() => {
    if (penSeen) store.markPenSeen();
  }, [penSeen, store]);
  // A pen that touched this web view counts at once, before native hears of it.
  const seenHere = useSyncExternalStore(store.subscribeUi, () => store.ui().penSeen, () => false);
  const fingerDraws = fingerDrawsFor({ pencilOnly, penSeen: penSeen || seenHere, draw: mode === 'draw' });
  const { setFingerDraws } = actions;
  useEffect(() => {
    setFingerDraws(fingerDraws);
  }, [fingerDraws, setFingerDraws]);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const offPalm = attachPalmGuard(window);
    const offColour = attachLiveColour(document.documentElement);
    return () => {
      offPalm();
      offColour();
    };
  }, []);
}
