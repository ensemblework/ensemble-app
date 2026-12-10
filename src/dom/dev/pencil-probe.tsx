'use dom';

import '../page-editor/editor.css';

import { EditorContent, useEditor } from '@tiptap/react';
import { IS_DOM, type DOMProps } from 'expo/dom';
import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';

import type { ProbeEvent, ProbeLayout } from '@/screens/dev/pencil-probe-tally';
import { colors } from '@/theme/tokens';

import { pageExtensions } from '../page-editor/extensions';
import { themeVars } from '../page-editor/theme-vars';

/**
 * Development only (`/dev/pencil-probe`): the page editor's own TipTap setup in a web view, with a bare ink probe
 * over it. It draws what a pen draws and reports, for milestone 0 of the app's page ink, what the web view sees:
 * pointer events from Apple Pencil (pressure, tilt, coalesced events, hover), the stylus touch (blocked or not,
 * which is what keeps iPadOS Scribble from typing), pen taps, finger drags and how far the web view's own page
 * scrolled, and any text typed right after a stroke. Native measures its own scrolling.
 */

export type PencilProbeProps = {
  layout: ProbeLayout;
  /** Cancel the stylus's touches (`preventDefault` on `touchstart` and `touchmove`), as the ink layer does. */
  blockScribble: boolean;
  onProbe?: (event: ProbeEvent) => void | Promise<void>;
  /** The content's height, for the native layout (the web view does not scroll there). */
  onHeight?: (height: number) => void | Promise<void>;
  dom?: DOMProps;
};

const SAMPLE = [
  '<h1>Lecture notes</h1>',
  '<p>Write over these words with the pen. If iPadOS Scribble is on, handwriting over typed text may turn into typed text: the probe reports any text typed right after a stroke.</p>',
  '<p>Draw beside a paragraph, circle a word, underline a line. Then drag with a finger to scroll, and drag with the pen: the probe says whether the page moved.</p>',
  '<p>Tap a <a href="https://example.com">link</a> with the pen, and hover the pen above the page if this iPad has hover.</p>',
  ...Array.from({ length: 24 }, (_, index) => `<p>Paragraph ${index + 1}. Revenue grew in the third quarter while costs stayed flat, so the margin widened. ${index % 3 === 0 ? 'The team hired two engineers and shipped the new onboarding.' : 'Questions for next week: pricing, the partner programme, and the roadmap.'}</p>`),
].join('');

type Stroke = {
  id: number;
  downAt: number;
  startTop: number;
  last: { x: number; y: number };
  moved: number;
  moves: number;
  coalesced: number;
  pressureMin: number;
  pressureMax: number;
  tiltMax: number;
  path: SVGPathElement | null;
  d: string;
  /** What the pen came down on (after pointer capture, the lift's target is the surface). */
  target: EventTarget | null;
};

const scrollTop = () => document.scrollingElement?.scrollTop ?? 0;

/** Where a pen tap landed, for the log: the element and its link if any. */
function describeTarget(target: EventTarget | null): string {
  if (!(target instanceof Element)) return 'nothing';
  const link = target.closest('a[href]');
  if (link) return `a link (${link.getAttribute('href')})`;
  return target.tagName.toLowerCase() + (target.className && typeof target.className === 'string' ? `.${target.className.split(' ')[0]}` : '');
}

export default function PencilProbe({ layout, blockScribble, onProbe, onHeight }: PencilProbeProps) {
  const surface = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const latest = useRef({ blockScribble, onProbe, layout });
  useLayoutEffect(() => {
    latest.current = { blockScribble, onProbe, layout };
  });
  const extensions = useMemo(() => pageExtensions({ placeholder: 'Write here' }), []);
  const editor = useEditor({ extensions, content: SAMPLE, editorProps: { attributes: { class: 'pe-content', spellcheck: 'true', autocapitalize: 'sentences' } } });

  useEffect(() => {
    if (!IS_DOM) return;
    document.documentElement.style.background = colors.bg;
    document.body.style.background = colors.bg;
    document.body.style.margin = '0';
  }, []);

  // The content's height, for the native layout.
  useEffect(() => {
    const node = surface.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => void onHeight?.(Math.ceil(node.getBoundingClientRect().height) + 48));
    observer.observe(node);
    return () => observer.disconnect();
  }, [onHeight]);

  useEffect(() => {
    const node = surface.current;
    if (!node) return;
    const report = (event: ProbeEvent) => void latest.current.onProbe?.(event);
    let stroke: Stroke | null = null;
    let strokes = 0;
    let lastPenUp: number | null = null;
    let lastHover = 0;
    let finger: { id: number; downAt: number; startTop: number; x: number; y: number; moved: number } | null = null;

    const local = (event: PointerEvent) => {
      const box = node.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const onTouch = (event: TouchEvent) => {
      const touch = event.changedTouches[0] as (Touch & { touchType?: string }) | undefined;
      if (!touch) return;
      const stylus = touch.touchType === 'stylus';
      const prevented = stylus && latest.current.blockScribble && event.cancelable;
      if (prevented) event.preventDefault();
      if (event.type === 'touchstart') report({ kind: 'touch', at: Date.now(), touchType: touch.touchType ?? 'unknown', force: touch.force ?? 0, prevented });
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === 'pen') {
        node.setPointerCapture?.(event.pointerId);
        const point = local(event);
        strokes += 1;
        stroke = { id: strokes, downAt: Date.now(), startTop: scrollTop(), last: point, moved: 0, moves: 0, coalesced: 0, pressureMin: event.pressure, pressureMax: event.pressure, tiltMax: Math.max(Math.abs(event.tiltX), Math.abs(event.tiltY)), path: null, d: `M${point.x.toFixed(1)} ${point.y.toFixed(1)}`, target: event.target };
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', stroke.d);
        path.setAttribute('stroke-width', String(1 + event.pressure * 3));
        svg.current?.appendChild(path);
        stroke.path = path;
        report({ kind: 'pen-down', at: stroke.downAt, layout: latest.current.layout, pressure: event.pressure, tiltX: event.tiltX, tiltY: event.tiltY });
      } else if (event.pointerType === 'touch' && !finger) {
        finger = { id: event.pointerId, downAt: Date.now(), startTop: scrollTop(), x: event.clientX, y: event.clientY, moved: 0 };
        report({ kind: 'finger-down', at: finger.downAt, layout: latest.current.layout });
      }
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'pen') {
        if (!stroke) {
          if (event.buttons === 0 && Date.now() - lastHover > 1_000) {
            lastHover = Date.now();
            report({ kind: 'pen-hover', at: lastHover });
          }
          return;
        }
        const samples = event.getCoalescedEvents?.() ?? [];
        stroke.moves += 1;
        stroke.coalesced += samples.length;
        for (const sample of samples.length ? samples : [event]) {
          const point = local(sample);
          stroke.moved += Math.hypot(point.x - stroke.last.x, point.y - stroke.last.y);
          stroke.last = point;
          stroke.pressureMin = Math.min(stroke.pressureMin, sample.pressure);
          stroke.pressureMax = Math.max(stroke.pressureMax, sample.pressure);
          stroke.tiltMax = Math.max(stroke.tiltMax, Math.abs(sample.tiltX), Math.abs(sample.tiltY));
          stroke.d += ` L${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
        }
        stroke.path?.setAttribute('d', stroke.d);
      } else if (finger && event.pointerId === finger.id) {
        finger.moved = Math.max(finger.moved, Math.hypot(event.clientX - finger.x, event.clientY - finger.y));
      }
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerType === 'pen' && stroke) {
        const at = Date.now();
        const done = stroke;
        stroke = null;
        lastPenUp = at;
        report({
          kind: 'pen-up',
          at,
          downAt: done.downAt,
          layout: latest.current.layout,
          moves: done.moves,
          coalesced: done.coalesced,
          moved: done.moved,
          ms: at - done.downAt,
          pressureMin: done.pressureMin,
          pressureMax: done.pressureMax,
          tiltMax: done.tiltMax,
          webScroll: Math.abs(scrollTop() - done.startTop),
        });
        if (done.moved < 6 && at - done.downAt < 300) report({ kind: 'pen-tap', at, target: describeTarget(done.target) });
      } else if (finger && event.pointerId === finger.id) {
        const done = finger;
        finger = null;
        report({ kind: 'finger-up', at: Date.now(), downAt: done.downAt, layout: latest.current.layout, moved: done.moved, webScroll: Math.abs(scrollTop() - done.startTop) });
      }
    };
    // Text typed into the page: right after a stroke it is most likely Scribble's.
    const onInput = (event: Event) => {
      const input = event as InputEvent;
      const sincePen = stroke ? 0 : lastPenUp === null ? null : Date.now() - lastPenUp;
      report({ kind: 'input', at: Date.now(), inputType: input.inputType, data: input.data ?? null, blockScribble: latest.current.blockScribble, sincePen });
    };

    node.addEventListener('touchstart', onTouch, { capture: true, passive: false });
    node.addEventListener('touchmove', onTouch, { capture: true, passive: false });
    node.addEventListener('pointerdown', onDown, true);
    node.addEventListener('pointermove', onMove, true);
    node.addEventListener('pointerup', onUp, true);
    node.addEventListener('pointercancel', onUp, true);
    node.addEventListener('beforeinput', onInput, true);
    return () => {
      node.removeEventListener('touchstart', onTouch, true);
      node.removeEventListener('touchmove', onTouch, true);
      node.removeEventListener('pointerdown', onDown, true);
      node.removeEventListener('pointermove', onMove, true);
      node.removeEventListener('pointerup', onUp, true);
      node.removeEventListener('pointercancel', onUp, true);
      node.removeEventListener('beforeinput', onInput, true);
    };
  }, []);

  const svgStyle: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none', fill: 'none', stroke: colors.tx, strokeLinecap: 'round', strokeLinejoin: 'round' };
  return (
    <div style={{ padding: '16px 20px 32px', minHeight: layout === 'web' ? '100vh' : undefined }}>
      <div ref={surface} className="ens-page-editor" style={{ ...themeVars, position: 'relative' }}>
        <EditorContent editor={editor} />
        <svg ref={svg} style={svgStyle} aria-hidden="true" />
      </div>
    </div>
  );
}
