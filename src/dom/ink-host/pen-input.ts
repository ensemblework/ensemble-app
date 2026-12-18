/**
 * Who may draw on a drawing surface in a web view, beside the ink layer's own rules (src/vendor/ink/input.ts), and
 * the palm rejection every surface shares (pages, Annotate, diagrams, the whiteboard), for Apple Pencil and a Galaxy's
 * S Pen alike (both are `pointerType: "pen"`). Pure, so it is tested without a browser; `use-ink-guard.ts` and the
 * whiteboard attach it.
 *
 * - Pencil only (this device's choice, on by default): once a pen has been used on this device, a finger never
 *   draws; it scrolls and taps. Off, a finger draws too while Draw is on (a pen always draws).
 * - A contact as big as a palm never reaches the page or the ink.
 * - A touch while a pen is down, or just after it lifts, is a palm resting on the screen: nobody gets it. A pen's
 *   own touches (iPad's `touchType: "stylus"`, or on Android a touch where the pen is) are never refused.
 */

/** A contact this wide or tall (CSS pixels) is a palm or the side of a hand, never a fingertip. */
export const PALM_SIZE_PX = 90;
/** Touches this soon after a pen lifts are the hand that held it. */
export const PALM_AFTER_PEN_MS = 500;
/** A pen that has sent nothing for this long is not down any more (its lift was lost). */
export const PEN_LOST_MS = 1500;
/** A touch this close (CSS pixels) to where a pen is down is the pen's own (Android sends a pen's touches untyped). */
export const PEN_TOUCH_PX = 12;

/** Whether a finger draws on a host with a Draw mode: only while Draw is on, and with Pencil only off once a pen was seen. */
export function fingerDrawsFor(input: { pencilOnly: boolean; penSeen: boolean; draw: boolean }): boolean {
  return input.draw && (!input.penSeen || !input.pencilOnly);
}

/** Whether a contact of this size is a palm (an unknown size is a finger). */
export function palmSized(width: number | undefined, height: number | undefined): boolean {
  return Math.max(width ?? 0, height ?? 0) >= PALM_SIZE_PX;
}

/** A pen's state as the guard tracks it: the pens down, when a pen last moved or lifted. */
export class PenWatch {
  private readonly down = new Set<number>();
  private lastSeen = -Infinity;
  private liftedAt = -Infinity;
  private at: { x: number; y: number } | null = null;

  pen(event: { type: string; pointerId: number; timeStamp: number; clientX?: number; clientY?: number }): void {
    this.lastSeen = event.timeStamp;
    if (event.clientX !== undefined && event.clientY !== undefined) this.at = { x: event.clientX, y: event.clientY };
    if (event.type === 'pointerdown') this.down.add(event.pointerId);
    else if (event.type === 'pointerup' || event.type === 'pointercancel') {
      this.down.delete(event.pointerId);
      this.liftedAt = event.timeStamp;
    }
  }

  /** Whether a touch at this point is where a pen is down: the pen's own contact, never a palm. */
  penAt(x: number | undefined, y: number | undefined): boolean {
    if (!this.at || this.down.size === 0 || x === undefined || y === undefined) return false;
    return Math.hypot(x - this.at.x, y - this.at.y) <= PEN_TOUCH_PX;
  }

  /** Whether a touch at `timeStamp` comes while a pen is down or just after it lifted. */
  guarding(timeStamp: number): boolean {
    if (this.down.size > 0 && timeStamp - this.lastSeen > PEN_LOST_MS) this.down.clear();
    return this.down.size > 0 || timeStamp - this.liftedAt < PALM_AFTER_PEN_MS;
  }
}

/** Whether a touch pointer-down is refused: a palm by its size, or a hand resting while a pen writes. */
export function refuseTouch(watch: PenWatch, event: { pointerType: string; width?: number; height?: number; timeStamp: number }): boolean {
  if (event.pointerType !== 'touch') return false;
  return palmSized(event.width, event.height) || watch.guarding(event.timeStamp);
}

type TouchLike = { radiusX?: number; radiusY?: number; touchType?: string; clientX?: number; clientY?: number };

/** Whether a touchstart or touchmove is a palm's: a contact that is not a Pencil and is palm sized, or any while a pen writes. */
export function refuseTouches(watch: PenWatch, touches: readonly TouchLike[], timeStamp: number): boolean {
  // A Pencil's touches say so (iPad); an S Pen's do not, but they are where the pen is.
  const fingers = touches.filter((touch) => touch.touchType !== 'stylus' && !watch.penAt(touch.clientX, touch.clientY));
  if (!fingers.length) return false;
  if (watch.guarding(timeStamp)) return true;
  return fingers.some((touch) => palmSized(touch.radiusX === undefined ? undefined : touch.radiusX * 2, touch.radiusY === undefined ? undefined : touch.radiusY * 2));
}

/**
 * Palm rejection for one web view: listens on the window in the capture phase, before the ink layer or Excalidraw,
 * and stops what `refuseTouch` and `refuseTouches` refuse. Returns the detach.
 */
export function attachPalmGuard(target: Window = window): () => void {
  const watch = new PenWatch();
  const stop = (event: Event) => {
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
  };
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType === 'pen') {
      watch.pen(event);
      return;
    }
    if (event.type === 'pointerdown' && refuseTouch(watch, event)) stop(event);
  };
  const onTouch = (event: TouchEvent) => {
    if (refuseTouches(watch, Array.from(event.changedTouches ?? []) as TouchLike[], event.timeStamp)) stop(event);
  };
  const capture = { capture: true } as const;
  const active = { capture: true, passive: false } as const;
  const kinds = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const;
  for (const kind of kinds) target.addEventListener(kind, onPointer, capture);
  target.addEventListener('touchstart', onTouch, active);
  return () => {
    for (const kind of kinds) target.removeEventListener(kind, onPointer, capture);
    target.removeEventListener('touchstart', onTouch, active);
  };
}

/**
 * Keeps the stroke in progress in the colour it was started with. The ink layer sets the live path's `fill`
 * attribute when a stroke starts; on iPad the web view could go on painting it in the colour before until the
 * finished stroke replaced it. The colour is copied into the path's own style as it is set, which the web view
 * always repaints. Returns the detach.
 */
export function attachLiveColour(root: Node): () => void {
  if (typeof MutationObserver === 'undefined') return () => {};
  const copy = (path: Element) => {
    const style = (path as SVGElement).style;
    const fill = path.getAttribute('fill');
    const opacity = path.getAttribute('fill-opacity');
    if (fill) style.setProperty('fill', fill);
    else style.removeProperty('fill');
    if (opacity) style.setProperty('fill-opacity', opacity);
    else style.removeProperty('fill-opacity');
  };
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      const target = record.target as Element;
      if (target.classList?.contains('ink-live')) copy(target);
    }
  });
  observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['fill', 'fill-opacity'] });
  return () => observer.disconnect();
}
