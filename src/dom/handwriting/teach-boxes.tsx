'use dom';

import './teach.css';

import type { DOMProps } from 'expo/dom';
import { IS_DOM } from 'expo/dom';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { ownGlyph, type Glyph, type StyleProfile } from '@/vendor/drawing';
import { boxFrameId, boxFromGlyph, GUIDE, glyphsFromBoxes, penStrokes, profileFromBoxes, TEACH_SECTIONS, type TeachSection } from '@/vendor/handwriting/teach';
import { InkLayer, defaultInkTap, useInk, useInkBusy, useInkSurface, type InkElement, type InkMode } from '@/vendor/ink';
import { colors } from '@/theme/tokens';

import type { InkModeName } from '../page-editor/commands';
import { inkVars } from '../page-editor/theme-vars';

/**
 * Teach my handwriting in the app (docs/SYSTEM_DESIGN.md §3, "Handwriting"): the web's boxes (ensemblework/ensemble,
 * apps/hub-web/components/handwriting/teach-handwriting.tsx), one character or word a box, written with the Pencil
 * (or a finger with Draw on). Each box is a bounded frame of the web's ink layer with the web's guide lines; its
 * strokes become the glyph by the web's own rules (`src/vendor/handwriting/teach.ts`). Native saves: on its Save
 * command this side makes the profile from the boxes (`profileFromBoxes`) and hands it back (`onProfile`).
 */

export type TeachCommand = { type: 'save' };

export type TeachBoxesProps = {
  /** The saved profile, or null when nothing is taught yet: its letters are drawn back into their boxes. */
  profile: StyleProfile | null;
  /** Keys learning from notes filled and the person has not written: kept on save while their box stays empty. */
  learned: string[];
  mode: InkModeName;
  command: { seq: number; command: TeachCommand } | null;
  /** How many boxes hold a letter, whether anything changed since the last save, and whether a pen has written here. */
  onState?: (state: { written: number; total: number; dirty: boolean; penSeen: boolean }) => void;
  /** The profile to save, made from the boxes, when native asked for it, and how many edits it holds. */
  onProfile?: (profile: StyleProfile, edits: number) => void;
  /** The edits the last successful save held (what `onProfile` said): the boxes are "not saved" past it. */
  savedEdits: number;
  onBusy?: (busy: boolean) => void;
  onModeChange?: (mode: InkModeName) => void;
  dom?: DOMProps;
};

type Boxes = Map<string, InkElement[]>;

function boxesFrom(profile: StyleProfile | null, learned: ReadonlySet<string>): Boxes {
  const boxes: Boxes = new Map();
  if (!profile) return boxes;
  for (const section of TEACH_SECTIONS) {
    for (const key of section.keys) {
      if (learned.has(key)) continue;
      const glyph = ownGlyph(profile.glyphs, key);
      if (glyph) boxes.set(key, boxFromGlyph(glyph, section.box, profile.pen));
    }
  }
  return boxes;
}

/** The app's tokens as the variables teach.css reads. */
const vars = {
  '--hw-tx': colors.tx,
  '--hw-tx2': colors.tx2,
  '--hw-mu': colors.mu,
  '--hw-s1': colors.s1,
  '--hw-s2': colors.s2,
  '--hw-line': colors.line,
  '--hw-green': colors.green,
  '--hw-blue-line': `${colors.blue}66`,
  '--hw-guide-strong': 'rgba(255,255,255,0.3)',
  '--hw-guide': 'rgba(255,255,255,0.2)',
  '--hw-guide-faint': 'rgba(255,255,255,0.09)',
} as CSSProperties;

// In its web view the list is the whole view; in the web preview (no web view) it fills the screen's box instead.
const page: CSSProperties = { position: IS_DOM ? 'fixed' : 'absolute', inset: 0, overflow: 'auto', background: colors.bg, WebkitOverflowScrolling: 'touch', ...vars };

export default function TeachBoxes(props: TeachBoxesProps) {
  return (
    <InkLayer.Root mode={props.mode as InkMode} onModeChange={(next) => props.onModeChange?.(next as InkModeName)} shortcuts={false}>
      <TeachBody {...props} />
    </InkLayer.Root>
  );
}

function TeachBody({ profile, learned: learnedKeys, command, savedEdits, onState, onProfile, onBusy }: TeachBoxesProps) {
  const ink = useInk();
  const busy = useInkBusy();
  const learned = useMemo(() => new Set(learnedKeys), [learnedKeys]);
  const [boxes, setBoxes] = useState<Boxes>(() => boxesFrom(profile, learned));
  // Each change to a box is an edit; the boxes are not saved while there are edits past the last save's.
  const [edits, setEdits] = useState(0);
  const dirty = edits > savedEdits;
  const [cache] = useState(() => new WeakMap<readonly InkElement[], Glyph | null>());
  const glyphs = useMemo(() => glyphsFromBoxes(boxes, cache), [boxes, cache]);
  const written = Object.keys(glyphs).length;
  const latest = useRef({ onState, onProfile, onBusy });
  useLayoutEffect(() => {
    latest.current = { onState, onProfile, onBusy };
  });

  // The ink's colours and controls follow the app's dark theme, as on a page.
  useEffect(() => {
    const root = document.documentElement;
    const before = root.dataset.theme;
    root.dataset.theme = 'dark';
    for (const [name, value] of Object.entries(inkVars)) root.style.setProperty(name, value);
    return () => {
      if (before === undefined) delete root.dataset.theme;
      else root.dataset.theme = before;
      for (const name of Object.keys(inkVars)) root.style.removeProperty(name);
    };
  }, []);

  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  useInkSurface(scroller, { className: 'hw-surface', onTap: defaultInkTap });

  const onBoxChange = useCallback((key: string, changed: InkElement[]) => {
    setBoxes((current) => {
      const byId = new Map((current.get(key) ?? []).map((element) => [element.id, element]));
      for (const element of changed) byId.set(element.id, element);
      const next = new Map(current);
      next.set(key, [...byId.values()]);
      return next;
    });
    setEdits((count) => count + 1);
  }, []);

  // Native's Save: the profile from the boxes, over the saved one (word samples learned from notes stay).
  const done = useRef(0);
  const state = useRef({ profile, boxes, glyphs, learned, edits });
  useLayoutEffect(() => {
    state.current = { profile, boxes, glyphs, learned, edits };
  });
  useEffect(() => {
    if (!command || command.seq <= done.current) return;
    done.current = command.seq;
    const now = state.current;
    latest.current.onProfile?.(profileFromBoxes(now.profile, now.boxes, now.glyphs, now.learned), now.edits);
  }, [command]);

  const total = useMemo(() => TEACH_SECTIONS.reduce((sum, section) => sum + section.keys.length, 0), []);
  useEffect(() => {
    latest.current.onState?.({ written, total, dirty, penSeen: ink.penSeen });
  }, [written, total, dirty, ink.penSeen]);
  useEffect(() => {
    latest.current.onBusy?.(busy);
  }, [busy]);

  return (
    <div ref={setScroller} style={page} className="hw-teach" data-teach="">
      {TEACH_SECTIONS.map((section) => (
        <SectionBoxes key={section.id} section={section} boxes={boxes} glyphs={glyphs} onChange={onBoxChange} />
      ))}
    </div>
  );
}

const EMPTY: InkElement[] = [];

function SectionBoxes({ section, boxes, glyphs, onChange }: { section: TeachSection; boxes: Boxes; glyphs: Record<string, Glyph>; onChange: (key: string, changed: InkElement[]) => void }) {
  const done = section.keys.filter((key) => glyphs[key]).length;
  return (
    <section className="hw-section" aria-label={section.title}>
      <header className="hw-section-head">
        <h3 className="hw-section-title">{section.title}</h3>
        <span className="hw-section-count" data-done={done === section.keys.length || undefined}>
          {done} of {section.keys.length}
        </span>
        <p className="hw-section-hint">{section.hint}</p>
      </header>
      <div className="hw-grid" data-words={section.box.width > section.box.height || undefined}>
        {section.keys.map((key) => (
          <Box key={key} char={key} box={section.box} elements={boxes.get(key) ?? EMPTY} onChange={onChange} />
        ))}
      </div>
    </section>
  );
}

/** How a key is read out: "a", "capital A", "full stop" (the web's). */
function spoken(key: string): string {
  const names: Record<string, string> = { '.': 'full stop', ',': 'comma', '?': 'question mark', '!': 'exclamation mark', "'": 'apostrophe', '"': 'quotation mark', '-': 'hyphen', ':': 'colon', ';': 'semicolon', '(': 'opening bracket', ')': 'closing bracket', '/': 'slash', '&': 'ampersand' };
  if (names[key]) return names[key];
  if (key.length === 1 && key !== key.toLowerCase()) return `capital ${key}`;
  return key;
}

const Box = memo(function Box({ char, box, elements, onChange }: { char: string; box: { width: number; height: number }; elements: InkElement[]; onChange: (key: string, changed: InkElement[]) => void }) {
  const ink = useInk();
  const strokes = penStrokes(elements);
  const written = strokes.length > 0;
  const frameId = boxFrameId(char);
  const change = useCallback((changed: InkElement[]) => onChange(char, changed), [char, onChange]);
  return (
    <div className="hw-cell" data-written={written || undefined} data-key={char} role="group" aria-label={`${spoken(char)}${written ? ', written' : ''}`}>
      <div className="hw-cell-head">
        <span className="hw-key" aria-hidden="true">
          {char}
        </span>
        {written ? (
          <button type="button" className="hw-clear" aria-label={`Clear ${spoken(char)}`} onClick={() => ink.deleteElements(frameId, strokes.map((stroke) => stroke.id))}>
            ×
          </button>
        ) : null}
      </div>
      <div className="hw-pad" style={{ aspectRatio: `${box.width} / ${box.height}` }}>
        <svg className="hw-guides" viewBox={`0 0 ${box.width} ${box.height}`} preserveAspectRatio="none" aria-hidden="true">
          <line className="hw-guide-faint" x1="0" x2={box.width} y1={GUIDE.ascender} y2={GUIDE.ascender} />
          <line className="hw-guide-x" x1="0" x2={box.width} y1={GUIDE.xHeight} y2={GUIDE.xHeight} />
          <line className="hw-guide-base" x1="0" x2={box.width} y1={GUIDE.baseline} y2={GUIDE.baseline} />
          <line className="hw-guide-faint" x1="0" x2={box.width} y1={GUIDE.descender} y2={GUIDE.descender} />
        </svg>
        <InkLayer.Frame id={frameId} elements={elements} onChange={change} size={box} />
      </div>
    </div>
  );
});
