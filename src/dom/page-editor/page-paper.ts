import { useLayoutEffect } from 'react';

import { paperStyle, ruled } from '@/vendor/draw/paper';
import type { DrawingBackground } from '@/vendor/shared/drawing-backgrounds';

const PROPS = ['background-image', 'background-size', 'background-position', 'background-repeat', '--paper-lh', '--paper-fs'] as const;

/**
 * The page's background (docs/SYSTEM_DESIGN.md §3, "Backgrounds"), a port of the web's `page-paper.tsx`: drawn as
 * the editor's own CSS background (its root reaches into the side margins and the room below the text, so a
 * background is always under the text and the ink, writing spaces included), with the web's tiles
 * (`src/vendor/draw/paper.ts`) in the dark page's colours. Ruled patterns take the text's line height and put a rule
 * just under the first line's baseline; `data-paper-ruled` keeps the blocks on the rules (editor.css). A zoomed page
 * (`zoom`, the text drawn scaled, its root not) gets its paper at the zoom, so the rules stay under the lines.
 */
export function usePagePaper(wrapper: HTMLElement | null, kind: DrawingBackground, zoom = 1) {
  useLayoutEffect(() => {
    if (!wrapper || kind === 'none') return;
    wrapper.setAttribute('data-paper', kind);
    if (ruled(kind)) wrapper.setAttribute('data-paper-ruled', '');
    const prose = wrapper.querySelector<HTMLElement>('.pe-content');
    let live = true;
    const draw = () => {
      if (!live) return;
      const box = wrapper.getBoundingClientRect();
      const text = prose?.getBoundingClientRect() ?? box;
      const style = prose ? getComputedStyle(prose) : null;
      // The text's own sizes (the rules' spacing, as editor.css lays the text out), and the same on screen.
      const ownSize = style ? parseFloat(style.fontSize) || 16 : 16;
      const ownLineHeight = style ? parseFloat(style.lineHeight) || ownSize * 1.55 : ownSize * 1.55;
      const size = ownSize * zoom;
      const lineHeight = ownLineHeight * zoom;
      const first = prose?.firstElementChild?.getBoundingClientRect().top ?? text.top;
      // A rule just under the first line's baseline: the line's middle plus half the text's size.
      const rule = first - box.top + (lineHeight + size) / 2 + size * 0.1;
      const paper = paperStyle(kind, {
        theme: 'dark',
        zoom,
        x: text.left - box.left,
        y: ruled(kind) ? rule - lineHeight : first - box.top,
        lineHeight: ruled(kind) ? lineHeight : undefined,
        // The cue column is the page's left margin; its rule stands just off the text.
        cue: kind === 'cornell' ? Math.max(4, text.left - box.left - 10) : undefined,
      });
      if (!paper) return;
      wrapper.style.setProperty('background-image', paper.backgroundImage);
      wrapper.style.setProperty('background-size', paper.backgroundSize);
      wrapper.style.setProperty('background-position', paper.backgroundPosition);
      wrapper.style.setProperty('background-repeat', paper.backgroundRepeat);
      wrapper.style.setProperty('--paper-lh', `${ownLineHeight}px`);
      wrapper.style.setProperty('--paper-fs', `${ownSize}px`);
    };
    draw();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(draw);
    observer?.observe(wrapper);
    if (prose) observer?.observe(prose);
    void document.fonts?.ready.then(draw);
    return () => {
      live = false;
      observer?.disconnect();
      for (const name of PROPS) wrapper.style.removeProperty(name);
      wrapper.removeAttribute('data-paper');
      wrapper.removeAttribute('data-paper-ruled');
    };
  }, [wrapper, kind, zoom]);
}
