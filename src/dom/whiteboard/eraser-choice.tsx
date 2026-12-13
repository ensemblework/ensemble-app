import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

import { colors } from '@/theme/tokens';

/**
 * The whiteboard's two erasers, beside Excalidraw's eraser button while either is in hand, as the web's
 * `components/whiteboard/eraser-choice.tsx`: Excalidraw's own, which removes whole objects, and the pixel eraser
 * (`src/vendor/whiteboard/pixel-eraser.ts`). Under the button when the tool bar is at the top, above it when the bar
 * is pinned to the bottom. The app's copy, in the app's colours (a web view of the DOM component, where a phone has
 * its own native choice instead).
 */
export type EraserKind = 'object' | 'pixel';

const KINDS: { id: EraserKind; label: string; name: string; hint: string }[] = [
  { id: 'object', label: 'Object', name: 'Object eraser', hint: 'Object eraser: removes whole strokes and shapes' },
  { id: 'pixel', label: 'Pixel', name: 'Pixel eraser', hint: 'Pixel eraser: rubs out pen strokes only where it passes' },
];

/** Excalidraw's eraser button in its tool bar (its test id; checked on an Excalidraw upgrade). */
const ERASER_BUTTON = '[data-testid="toolbar-eraser"]';
/** Excalidraw's hint line under its tool bar (class name; checked on an Excalidraw upgrade). */
const HINT = '.excalidraw .HintViewer';
const GAP = 8;
const EDGE = 8;
/** Room Excalidraw's own buttons take along the right edge. */
const RIGHT_CLEAR = 72;

type Place = { left: number; top: number; above: boolean };

export function EraserChoice({ frame, kind, onChoose }: { frame: HTMLElement | null; kind: EraserKind; onChoose: (kind: EraserKind) => void }) {
  const self = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Place | null>(null);

  useLayoutEffect(() => {
    if (!frame) return;
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const button = frame.querySelector(ERASER_BUTTON)?.closest<HTMLElement>('.ToolIcon');
        const rect = button?.getBoundingClientRect();
        if (!rect || rect.width === 0) {
          setPlace(null);
          return;
        }
        const box = frame.getBoundingClientRect();
        const width = self.current?.offsetWidth ?? 0;
        let centre = rect.left + rect.width / 2 - box.left;
        if (width && centre + width / 2 > box.width - RIGHT_CLEAR) centre = rect.right - box.left - width / 2;
        const left = width ? Math.min(Math.max(centre, width / 2 + EDGE), box.width - width / 2 - EDGE) : centre;
        const above = rect.top - box.top > box.height / 2;
        let top = above ? rect.top - box.top - GAP : rect.bottom - box.top + GAP;
        // Excalidraw's hint under the tool bar stays readable: the chooser goes below it.
        const hint = frame.querySelector<HTMLElement>(HINT)?.getBoundingClientRect();
        if (!above && hint && hint.height > 0 && hint.top - box.top < top + 40) top = Math.max(top, hint.bottom - box.top + 4);
        setPlace((last) => (last && last.left === left && last.top === top && last.above === above ? last : { left, top, above }));
      });
    };
    measure();
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    resize?.observe(frame);
    if (self.current) resize?.observe(self.current);
    const changes = typeof MutationObserver === 'undefined' ? null : new MutationObserver(measure);
    changes?.observe(frame, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(raf);
      resize?.disconnect();
      changes?.disconnect();
    };
  }, [frame]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = KINDS.findIndex((item) => item.id === kind);
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const next = KINDS[(index + step + KINDS.length) % KINDS.length]!.id;
    onChoose(next);
    self.current?.querySelector<HTMLButtonElement>(`[data-eraser="${next}"]`)?.focus();
  };

  return (
    <div
      ref={self}
      role="radiogroup"
      aria-label="Eraser"
      className="wb-eraser-choice"
      data-above={place?.above || undefined}
      style={place ? { left: place.left, top: place.top, background: colors.s2, color: colors.tx2 } : { visibility: 'hidden' }}
      onKeyDown={onKeyDown}>
      {KINDS.map(({ id, label, name, hint }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={kind === id}
          aria-label={name}
          title={hint}
          tabIndex={kind === id ? 0 : -1}
          data-eraser={id}
          className="wb-eraser-option"
          onClick={() => onChoose(id)}>
          <EraserIcon kind={id} />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

/** The web's icons: lucide's square-x for the object eraser, its eraser for the pixel one. */
function EraserIcon({ kind }: { kind: EraserKind }) {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === 'object' ? (
        <>
          <rect width={18} height={18} x={3} y={3} rx={2} />
          <path d="m15 9-6 6" />
          <path d="m9 9 6 6" />
        </>
      ) : (
        <>
          <path d="M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21" />
          <path d="m5.082 11.09 8.828 8.828" />
        </>
      )}
    </svg>
  );
}
