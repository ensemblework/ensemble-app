import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { anchorScroll, clampZoom } from '@/dom/file-annotate/file-pages';

/**
 * Two fingers pinch to zoom and pan a drawing surface that scrolls itself (a diagram), as GoodNotes and Freeform do,
 * while a pen writes: the point between the fingers stays under them, the surface lays itself out again at the new
 * zoom (so text, lines and ink are drawn crisp at it, not stretched), and one finger scrolls both ways once zoomed
 * in. A pen's touches (iPad's `touchType: "stylus"`) never pinch. iOS's own page zoom stays off. Pure DOM, for
 * a DOM component; `file-annotate.tsx` keeps its own, which anchors to a page among many.
 */

export type PinchZoom = {
  zoom: number;
  /** Back to 100%, keeping the top left where it is. */
  reset: () => void;
};

type Pinch = { distance: number; zoom: number; fx: number; fy: number };

function fingers(event: TouchEvent): Touch[] {
  return Array.from(event.touches).filter((touch) => (touch as Touch & { touchType?: string }).touchType !== 'stylus');
}

export function usePinchZoom({
  scroller,
  content,
  enabled,
  onZoom,
}: {
  /** The element that scrolls. */
  scroller: HTMLElement | null;
  /** The zoomed content inside it: the pinch's point is kept as a fraction of its box. */
  content: HTMLElement | null;
  /** Off while a finger draws (Draw with Pencil only off), so two fingers never fight a stroke. */
  enabled: boolean;
  /** The zoom once it has settled, for native's zoom badge. */
  onZoom?: (zoom: number) => void;
}): PinchZoom {
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(zoom);
  useLayoutEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);
  const latest = useRef({ onZoom, content });
  useLayoutEffect(() => {
    latest.current = { onZoom, content };
  });
  useEffect(() => {
    const timer = setTimeout(() => latest.current.onZoom?.(zoom), 150);
    return () => clearTimeout(timer);
  }, [zoom]);

  // After a zoom is laid out, the point that was between the fingers goes back under them.
  const anchor = useRef<{ fx: number; fy: number; x: number; y: number } | null>(null);
  const place = useCallback((node: HTMLElement, at: { fx: number; fy: number; x: number; y: number }) => {
    const box = latest.current.content;
    if (!box) return;
    const outer = node.getBoundingClientRect();
    const inner = box.getBoundingClientRect();
    const next = anchorScroll({ left: inner.left - outer.left + node.scrollLeft, top: inner.top - outer.top + node.scrollTop, width: inner.width, height: inner.height }, at);
    node.scrollLeft = next.left;
    node.scrollTop = next.top;
  }, []);
  useLayoutEffect(() => {
    const at = anchor.current;
    if (!at || !scroller) return;
    anchor.current = null;
    place(scroller, at);
  }, [zoom, place, scroller]);

  useEffect(() => {
    if (!scroller || !enabled) return;
    let pinch: Pinch | null = null;
    let zoomNow = zoomRef.current;
    const midpoint = (touches: Touch[]) => {
      const [a, b] = [touches[0]!, touches[1]!];
      const outer = scroller.getBoundingClientRect();
      return { distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2, x: (a.clientX + b.clientX) / 2 - outer.left, y: (a.clientY + b.clientY) / 2 - outer.top };
    };
    const onStart = (event: TouchEvent) => {
      const touches = fingers(event);
      const box = latest.current.content;
      if (touches.length !== 2 || event.touches.length !== 2 || !box) return;
      const at = midpoint(touches);
      const inner = box.getBoundingClientRect();
      if (at.distance < 1 || inner.width <= 0 || inner.height <= 0) return;
      zoomNow = zoomRef.current;
      pinch = { distance: at.distance, zoom: zoomNow, fx: (at.clientX - inner.left) / inner.width, fy: (at.clientY - inner.top) / inner.height };
      if (event.cancelable) event.preventDefault();
    };
    const onMove = (event: TouchEvent) => {
      const touches = fingers(event);
      if (!pinch || touches.length < 2) return;
      if (event.cancelable) event.preventDefault();
      const at = midpoint(touches);
      const next = clampZoom((pinch.zoom * at.distance) / pinch.distance);
      const point = { fx: pinch.fx, fy: pinch.fy, x: at.x, y: at.y };
      if (next !== zoomNow) {
        zoomNow = next;
        anchor.current = point;
        setZoom(next);
      } else {
        // Both fingers moving together pan.
        place(scroller, point);
      }
    };
    const onEnd = (event: TouchEvent) => {
      if (fingers(event).length < 2) pinch = null;
    };
    const onGesture = (event: Event) => event.preventDefault();
    const active = { passive: false } as const;
    scroller.addEventListener('touchstart', onStart, active);
    scroller.addEventListener('touchmove', onMove, active);
    scroller.addEventListener('touchend', onEnd);
    scroller.addEventListener('touchcancel', onEnd);
    scroller.addEventListener('gesturestart', onGesture, active);
    scroller.addEventListener('gesturechange', onGesture, active);
    return () => {
      scroller.removeEventListener('touchstart', onStart);
      scroller.removeEventListener('touchmove', onMove);
      scroller.removeEventListener('touchend', onEnd);
      scroller.removeEventListener('touchcancel', onEnd);
      scroller.removeEventListener('gesturestart', onGesture);
      scroller.removeEventListener('gesturechange', onGesture);
    };
  }, [scroller, enabled, place]);

  const reset = useCallback(() => setZoom(1), []);
  return { zoom, reset };
}

/** Whether a finger draws on this surface now, so two fingers must not zoom it: only in Draw, with Pencil only off or no pen seen yet. */
export function fingersDrawIn(mode: string, pencilOnly: boolean | undefined, penSeen: boolean | undefined): boolean {
  return mode === 'draw' && !(pencilOnly !== false && penSeen);
}
