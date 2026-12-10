/**
 * The Pencil probe's arithmetic (development only, `/dev/pencil-probe`): what the web view reported and how the
 * native page scrolled, turned into the four answers milestone 0 of the app's page ink needs (see
 * src/screens/dev/pencil-probe.tsx). Pure, so it is tested without a device.
 */

/** Where the probe's page scrolls: natively around a web view that does not scroll (the page editor today), or in the web view. */
export type ProbeLayout = 'native' | 'web';

export type ProbeEvent =
  | { kind: 'pen-down'; at: number; layout: ProbeLayout; pressure: number; tiltX: number; tiltY: number }
  | {
      kind: 'pen-up';
      at: number;
      /** When the pen went down (the web view's clock is the phone's: `Date.now()` on both sides). */
      downAt: number;
      layout: ProbeLayout;
      /** Pointer events in the stroke, and the coalesced events inside them (Pencil reports 240 a second). */
      moves: number;
      coalesced: number;
      /** How far the pen went, in CSS pixels, and how long it was down. */
      moved: number;
      ms: number;
      pressureMin: number;
      pressureMax: number;
      tiltMax: number;
      /** How far the web view's own page scrolled while the pen was down. */
      webScroll: number;
    }
  | { kind: 'pen-hover'; at: number }
  | { kind: 'pen-tap'; at: number; target: string }
  | { kind: 'touch'; at: number; touchType: string; force: number; prevented: boolean }
  | { kind: 'finger-down'; at: number; layout: ProbeLayout }
  | { kind: 'finger-up'; at: number; downAt: number; layout: ProbeLayout; moved: number; webScroll: number }
  | { kind: 'input'; at: number; inputType: string; data: string | null; blockScribble: boolean; sincePen: number | null };

/** The native page's scroll offset at a moment (every `onScroll`, plus one at the start). */
export type ScrollSample = { at: number; y: number };

type Scrolled = { strokes: number; scrolled: number; maxPx: number };

export type ProbeSummary = {
  pen: { strokes: number; pressureMin: number | null; pressureMax: number | null; tilt: boolean; coalescedPerMove: number | null; hover: boolean; stylusTouches: number; prevented: number };
  /** Pen strokes during which the page scrolled, by layout. */
  penScroll: Record<ProbeLayout, Scrolled>;
  /** Finger drags that scrolled the page, by layout. */
  fingerScroll: Record<ProbeLayout, Scrolled>;
  /** Text typed right after or during a pen stroke (iPadOS Scribble), with and without the stylus touch blocked. */
  scribble: { blocked: string[]; open: string[] };
};

/** Movement under this is not a scroll (a pixel of rounding, the web view settling). */
export const SCROLL_SLOP_PX = 3;
/** Native scroll events can trail the pen's lift a little. */
const AFTER_MS = 150;
/** Text typed this soon after a pen stroke counts as Scribble's. */
export const SCRIBBLE_MS = 2_000;
const TYPED = new Set(['insertText', 'insertReplacementText', 'insertFromComposition', 'insertCompositionText', 'insertFromDrop']);

/** How far the native page moved from where it was when `from` began, until `to` (plus a little after). */
export function nativeScrollBetween(scrolls: readonly ScrollSample[], from: number, to: number): number {
  let base = 0;
  for (const sample of scrolls) if (sample.at <= from) base = sample.y;
  let most = 0;
  for (const sample of scrolls) if (sample.at > from && sample.at <= to + AFTER_MS) most = Math.max(most, Math.abs(sample.y - base));
  return most;
}

function count(bucket: Scrolled, px: number): void {
  bucket.strokes += 1;
  if (px > SCROLL_SLOP_PX) {
    bucket.scrolled += 1;
    bucket.maxPx = Math.max(bucket.maxPx, Math.round(px));
  }
}

const empty = (): Record<ProbeLayout, Scrolled> => ({ native: { strokes: 0, scrolled: 0, maxPx: 0 }, web: { strokes: 0, scrolled: 0, maxPx: 0 } });

export function tally(events: readonly ProbeEvent[], scrolls: readonly ScrollSample[]): ProbeSummary {
  const summary: ProbeSummary = {
    pen: { strokes: 0, pressureMin: null, pressureMax: null, tilt: false, coalescedPerMove: null, hover: false, stylusTouches: 0, prevented: 0 },
    penScroll: empty(),
    fingerScroll: empty(),
    scribble: { blocked: [], open: [] },
  };
  let moves = 0;
  let coalesced = 0;
  for (const event of events) {
    switch (event.kind) {
      case 'pen-up': {
        summary.pen.strokes += 1;
        summary.pen.pressureMin = Math.min(summary.pen.pressureMin ?? 1, event.pressureMin);
        summary.pen.pressureMax = Math.max(summary.pen.pressureMax ?? 0, event.pressureMax);
        if (event.tiltMax > 0) summary.pen.tilt = true;
        moves += event.moves;
        coalesced += event.coalesced;
        const px = event.layout === 'native' ? nativeScrollBetween(scrolls, event.downAt, event.at) : event.webScroll;
        count(summary.penScroll[event.layout], px);
        break;
      }
      case 'pen-hover':
        summary.pen.hover = true;
        break;
      case 'touch':
        if (event.touchType === 'stylus') {
          summary.pen.stylusTouches += 1;
          if (event.prevented) summary.pen.prevented += 1;
        }
        break;
      case 'finger-up': {
        const px = event.layout === 'native' ? nativeScrollBetween(scrolls, event.downAt, event.at) : event.webScroll;
        // A tap is not a drag: only movement says whether a finger could scroll.
        if (event.moved > SCROLL_SLOP_PX * 3) count(summary.fingerScroll[event.layout], px);
        break;
      }
      case 'input':
        if (TYPED.has(event.inputType) && event.sincePen !== null && event.sincePen <= SCRIBBLE_MS && event.data) {
          (event.blockScribble ? summary.scribble.blocked : summary.scribble.open).push(event.data);
        }
        break;
      case 'pen-down':
      case 'finger-down':
      case 'pen-tap':
        break;
    }
  }
  if (moves) summary.pen.coalescedPerMove = Math.round((coalesced / moves) * 10) / 10;
  return summary;
}

const share = (bucket: Scrolled) => (bucket.strokes ? `${bucket.scrolled} of ${bucket.strokes}${bucket.scrolled ? ` (up to ${bucket.maxPx} px)` : ''}` : 'not tried');

/** The four answers, in words for the owner's screenshot. */
export function answers(summary: ProbeSummary): string[] {
  const { pen } = summary;
  const pressure = pen.pressureMin === null || pen.pressureMax === null ? 'no pen strokes yet' : `pressure ${pen.pressureMin.toFixed(2)} to ${pen.pressureMax.toFixed(2)}${pen.pressureMax - pen.pressureMin > 0.05 ? '' : ' (does not vary)'}`;
  return [
    `1. Pen events: ${pen.strokes} strokes, ${pressure}, tilt ${pen.tilt ? 'yes' : 'no'}, ${pen.coalescedPerMove ?? 0} coalesced per move, hover ${pen.hover ? 'yes' : 'no'}, stylus touches ${pen.stylusTouches} (${pen.prevented} blocked).`,
    `2. Pen strokes that scrolled the page: native scroll ${share(summary.penScroll.native)}; web view scroll ${share(summary.penScroll.web)}.`,
    `3. Scribble typed: with the stylus blocked ${summary.scribble.blocked.length ? summary.scribble.blocked.map((text) => `"${text}"`).join(', ') : 'nothing'}; not blocked ${summary.scribble.open.length ? summary.scribble.open.map((text) => `"${text}"`).join(', ') : 'nothing'}.`,
    `4. Finger drags that scrolled: native scroll ${share(summary.fingerScroll.native)}; web view scroll ${share(summary.fingerScroll.web)}.`,
  ];
}

const time = (at: number) => new Date(at).toISOString().slice(11, 23);

/** One line of the on-screen log. */
export function describe(event: ProbeEvent, scrolls: readonly ScrollSample[] = []): string {
  const at = time(event.at);
  switch (event.kind) {
    case 'pen-down':
      return `${at} pen down (${event.layout}) pressure ${event.pressure.toFixed(2)} tilt ${event.tiltX}/${event.tiltY}`;
    case 'pen-up': {
      const scrolled = event.layout === 'native' ? nativeScrollBetween(scrolls, event.downAt, event.at) : event.webScroll;
      return `${at} pen up: ${event.moves} moves (${event.coalesced} coalesced), ${Math.round(event.moved)} px in ${event.ms} ms, pressure ${event.pressureMin.toFixed(2)}-${event.pressureMax.toFixed(2)}, page scrolled ${Math.round(scrolled)} px`;
    }
    case 'pen-hover':
      return `${at} pen hovering`;
    case 'pen-tap':
      return `${at} pen tap on ${event.target}`;
    case 'touch':
      return `${at} touch ${event.touchType} force ${event.force.toFixed(2)}${event.prevented ? ' (blocked)' : ''}`;
    case 'finger-down':
      return `${at} finger down (${event.layout})`;
    case 'finger-up': {
      const scrolled = event.layout === 'native' ? nativeScrollBetween(scrolls, event.downAt, event.at) : event.webScroll;
      return `${at} finger up: moved ${Math.round(event.moved)} px, page scrolled ${Math.round(scrolled)} px`;
    }
    case 'input':
      return `${at} text ${event.inputType}${event.data ? ` "${event.data}"` : ''}${event.sincePen !== null ? ` ${event.sincePen} ms after the pen` : ''}`;
  }
}
