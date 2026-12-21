/**
 * Pure helpers for `MarkdownView`: how it lexes (with page highlights), which links are Ensemble records (shown as
 * cards, never as raw URLs), where an image comes from, and how wide each
 * column of a table should be. No React here, so each piece is unit tested.
 */

import { Marked, type Token, type TokenizerExtension } from 'marked';

import { DEFAULT_HIGHLIGHT, highlightColor, type HighlightColor } from '@/dom/page-editor/commands';

// ---------- Highlights ----------

/** Highlighted words: `==words==` (yellow) or `<mark data-color="green">words</mark>`, as pages write them. */
export type HighlightToken = { type: 'highlight'; raw: string; color: HighlightColor; tokens: Token[] };

// As the web's page Markdown (shared-types `page-markdown.ts`): `==` not touching a letter, digit or `=` on either
// side (so `a==b` and `a == b` stay as they are), and `<mark>` with an optional colour (bare is yellow). No length
// limit, and linear: `==` stops at the next `=`, `<mark>` at the next `<mark` or `</mark>`.
const EQUALS = /^==([^=\s](?:[^=\n]*[^=\s])?)==(?![\p{L}\p{N}=])/u;
const MARK = /^<mark(?:\s+data-color="([a-z]{1,12})")?>((?:(?!<\/?mark[\s>])[^\n])+)<\/mark>/;
const STARTS = /(?<![\p{L}\p{N}=])==(?!=)|<mark[\s>]/u;

const highlight: TokenizerExtension = {
  name: 'highlight',
  level: 'inline',
  start: (src) => src.match(STARTS)?.index,
  tokenizer(src, tokens) {
    const mark = MARK.exec(src);
    if (mark) return { type: 'highlight', raw: mark[0], color: highlightColor(mark[1] ?? DEFAULT_HIGHLIGHT), tokens: this.lexer.inlineTokens(mark[2]!) };
    const equals = EQUALS.exec(src);
    if (!equals) return undefined;
    // Not straight after a letter, digit or `=` (the text before was a token of its own).
    const before = tokens.at(-1)?.raw.slice(-1) ?? '';
    if (/[\p{L}\p{N}=]/u.test(before)) return undefined;
    return { type: 'highlight', raw: equals[0], color: DEFAULT_HIGHLIGHT, tokens: this.lexer.inlineTokens(equals[1]!) };
  },
};

const withHighlights = new Marked({ extensions: [highlight] });

/** Markdown as `marked` lexes it, plus page highlights (`HighlightToken`). */
export function lexMarkdown(source: string): Token[] {
  return withHighlights.lexer(source);
}

// ---------- Ensemble records ----------

export type RecordKind = 'file' | 'page' | 'task' | 'diagram' | 'plot' | 'project' | 'meeting' | 'dataset';

/** An Ensemble record a reply links to. `path` is its address on the web app (`/pages/<id>`). */
export type RecordLink = { kind: RecordKind; id: string; label: string | null; path: string };

export const RECORD_KIND_LABEL: Record<RecordKind, string> = {
  file: 'File',
  page: 'Page',
  task: 'Task',
  diagram: 'Diagram',
  plot: 'Plot',
  project: 'Project',
  meeting: 'Meeting',
  dataset: 'Dataset',
};

const RECORD_PATHS: [RegExp, RecordKind][] = [
  [/^\/files\/([\w-]{8,})/, 'file'],
  [/^\/pages\/([\w-]{8,})/, 'page'],
  [/^\/tasks\/([\w-]{8,})/, 'task'],
  [/^\/diagrams\/([\w-]{8,})/, 'diagram'],
  [/^\/plots\/([\w-]{8,})/, 'plot'],
  [/^\/projects\/([\w-]{8,})/, 'project'],
  [/^\/context\/datasets\/([\w-]{8,})/, 'dataset'],
];

const HANDLE_KIND: Record<string, RecordKind> = {
  file: 'file',
  files: 'file',
  document: 'file',
  page: 'page',
  pages: 'page',
  task: 'task',
  tasks: 'task',
  diagram: 'diagram',
  plot: 'plot',
  project: 'project',
  projects: 'project',
  meeting: 'meeting',
  dataset: 'dataset',
};

/** `ensemble://task/<id>`: the handle agents and Ensemble Node replies use for a record. */
export const HANDLE_PATTERN = /ensemble:\/\/([a-z_]+)\/([\w-]{8,})/gi;

function hostOf(url: string): string | null {
  const match = /^https?:\/\/([^/?#:]+)/i.exec(url);
  return match ? match[1]!.toLowerCase() : null;
}

/** The hosts whose links are Ensemble's own: the web app's and the API's, and any `*.ensemblework.com`. */
export function ensembleHosts(...urls: string[]): string[] {
  return urls.map(hostOf).filter((host): host is string => Boolean(host));
}

function isEnsembleHost(host: string, hosts: readonly string[]): boolean {
  return hosts.includes(host) || host === 'ensemblework.com' || host.endsWith('.ensemblework.com');
}

/**
 * The record a link names (as the web's `recordOf`): an `ensemble://` handle,
 * a Hub link on one of `hosts`, or a Hub path (`/tasks/<id>`). Null for any
 * other link. A record's id has a digit, so `/pages/new` is a screen, not a record.
 */
export function recordOf(href: string, label: string | null, hosts: readonly string[]): RecordLink | null {
  const text = href.trim().replace(/^<|>$/g, '');
  const handle = /^ensemble:\/\/([a-z_]+)\/([\w-]{8,})/i.exec(text);
  if (handle) {
    const kind = HANDLE_KIND[handle[1]!.toLowerCase()];
    const id = handle[2]!;
    if (!kind || !/\d/.test(id)) return null;
    const path = kind === 'meeting' ? `/meetings?session=${id}` : kind === 'dataset' ? `/context/datasets/${id}` : `/${kind}s/${id}`;
    return { kind, id, label: cleanLabel(label, text), path };
  }
  let path = text;
  const host = hostOf(text);
  if (host) {
    if (!isEnsembleHost(host, hosts)) return null;
    path = text.replace(/^https?:\/\/[^/]+/i, '') || '/';
  }
  if (!path.startsWith('/')) return null;
  const meeting = /^\/meetings\?session=([\w-]{8,})/.exec(path);
  if (meeting && /\d/.test(meeting[1]!)) return { kind: 'meeting', id: meeting[1]!, label: cleanLabel(label, text), path };
  for (const [pattern, kind] of RECORD_PATHS) {
    const match = pattern.exec(path);
    if (match && /\d/.test(match[1]!)) return { kind, id: match[1]!, label: cleanLabel(label, text), path: path.split('#')[0]! };
  }
  return null;
}

/** Whether a link's words are only its address (an autolink, a pasted URL or handle): such words are never shown. */
export function isAddress(label: string | null | undefined): boolean {
  if (!label) return true;
  const text = label.trim();
  return /^(https?:\/\/|ensemble:\/\/|www\.)\S*$/i.test(text) || /^\/(files|pages|tasks|diagrams|plots|projects|meetings)\/\S*$/i.test(text);
}

/** A link's words without paired emphasis or code marks; underscores inside a name (`01_ARCHITECTURE.md`) stay. */
function cleanLabel(label: string | null, href: string): string | null {
  const text =
    label
      ?.replace(/(\*\*|\*|`)(.+?)\1/g, '$2')
      .replace(/^(__|_)(.+)\1$/, '$2')
      .trim() ?? '';
  if (!text || text === href || isAddress(text)) return null;
  return text;
}

/** A record's key, to show each one once. */
export function recordKey(record: Pick<RecordLink, 'kind' | 'id'>): string {
  return `${record.kind}:${record.id.toLowerCase()}`;
}

/**
 * Text with its bare `ensemble://` handles cut out as their own pieces, so a
 * handle written in a sentence shows as the record, not as an address.
 */
export function splitHandles(text: string): ({ type: 'text'; text: string } | { type: 'handle'; href: string })[] {
  const parts: ({ type: 'text'; text: string } | { type: 'handle'; href: string })[] = [];
  let last = 0;
  for (const match of text.matchAll(HANDLE_PATTERN)) {
    const at = match.index ?? 0;
    if (at > last) parts.push({ type: 'text', text: text.slice(last, at) });
    parts.push({ type: 'handle', href: match[0] });
    last = at + match[0].length;
  }
  if (last < text.length) parts.push({ type: 'text', text: text.slice(last) });
  return parts;
}

// ---------- Images ----------

export type ImageSource =
  | { kind: 'uri'; uri: string }
  /** A file kept in Ensemble's Files: read with the signed-in key. */
  | { kind: 'file'; id: string }
  /** A path on the agent's computer (`screenshots/a.png`): the phone cannot load it. */
  | { kind: 'local'; name: string };

/** Where an image in Markdown comes from. */
export function imageSource(src: string, hosts: readonly string[]): ImageSource {
  const text = src.trim().replace(/^<|>$/g, '');
  if (/^data:image\//i.test(text)) return { kind: 'uri', uri: text };
  const record = recordOf(text, null, hosts);
  if (record?.kind === 'file') return { kind: 'file', id: record.id };
  // The API's own address for a file's bytes.
  const original = /\/api\/documents\/([\w-]{8,})\/original/.exec(text);
  if (original && hostOf(text) && isEnsembleHost(hostOf(text)!, hosts)) return { kind: 'file', id: original[1]! };
  if (/^https?:\/\//i.test(text)) return { kind: 'uri', uri: text };
  const name = text.split(/[\\/]/).pop() || text;
  return { kind: 'local', name };
}

// ---------- Tables ----------

/** Roughly how many points one character takes at the table's text size (14.5 pt system font). */
const CHAR_WIDTH = 7.6;
/** Cell padding on both sides together. */
const CELL_PADDING = 24;

/** A column of prose is never narrower than this when the table has to scroll anyway. */
const PROSE_MIN = 168;
/** A table whose words need at most this much more than its width is narrowed to fit rather than scrolled. */
const NEAR_FIT = 1.3;

/**
 * A width for each column, as a browser lays out a table: each column wants
 * its longest line and needs at least its longest word (between `min` and
 * `max`). When everything fits in `fill` (the width the table has), the spare
 * width is shared out in proportion. When the lines do not fit but the words
 * do, each column gets its longest word and the rest goes to the columns with
 * the most text, so cells wrap and the table fits the screen. Only when even
 * the words do not fit does the table scroll sideways, with prose columns
 * kept wide enough to read.
 */
export function tableColumnWidths(header: readonly string[], rows: readonly (readonly string[])[], { min = 76, max = 240, fill = 0 }: { min?: number; max?: number; fill?: number } = {}): number[] {
  const columns = header.length;
  const cellsOf = (column: number) => [header[column] ?? '', ...rows.map((row) => row[column] ?? '')];
  const clamp = (width: number) => Math.round(Math.min(max, Math.max(min, width)));
  const natural = Array.from({ length: columns }, (_, column) => {
    const longest = Math.max(0, ...cellsOf(column).map((cell) => Math.max(0, ...cell.split('\n').map((line) => line.length))));
    // A header is bold: a little wider per character.
    const headerExtra = (header[column]?.length ?? 0) >= longest ? 1.06 : 1;
    return clamp(longest * CHAR_WIDTH * headerExtra + CELL_PADDING);
  });
  if (!fill) return natural;
  const needed = Array.from({ length: columns }, (_, column) => {
    const longestWord = (cell: string) => Math.max(0, ...cell.split(/\s+/).map((part) => part.length));
    // A header's word is bold: a little wider per character.
    const word = Math.max(longestWord(header[column] ?? '') * 1.06, ...rows.map((row) => longestWord(row[column] ?? '')));
    return Math.min(natural[column]!, clamp(word * CHAR_WIDTH + CELL_PADDING));
  });
  const total = (widths: readonly number[]) => widths.reduce((sum, width) => sum + width, 0);
  const share = (base: number[], weights: readonly number[], spare: number) => {
    const weight = total(weights);
    if (spare <= 0 || weight <= 0) return base;
    const shared = base.map((width, column) => Math.floor(width + (spare * weights[column]!) / weight));
    shared[shared.length - 1]! += fill - total(shared);
    return shared;
  };
  if (total(natural) <= fill) return share([...natural], natural, fill - total(natural));
  if (total(needed) <= fill) {
    const room = natural.map((width, column) => width - needed[column]!);
    return share([...needed], room, fill - total(needed));
  }
  // Nearly fits word by word: share the width by how much text each column has, and a long path breaks inside its cell.
  if (total(needed) <= fill * NEAR_FIT) {
    const scaled = natural.map((width) => Math.max(min, Math.floor((width * fill) / total(natural))));
    scaled[scaled.length - 1]! += fill - total(scaled);
    if (scaled[scaled.length - 1]! >= min) return scaled;
  }
  // Too wide even word by word: it scrolls; columns of prose stay readable.
  return needed.map((width, column) => Math.max(width, Math.min(natural[column]!, PROSE_MIN)));
}

// ---------- Records in a parsed document ----------

/** The most record cards one document shows (as the web). */
export const MAX_RECORD_CARDS = 8;

/** The parts of a `marked` token these helpers read. */
export type ModelToken = { type: string; raw?: string; text?: string; href?: string; tokens?: ModelToken[]; items?: { tokens: ModelToken[] }[]; header?: { tokens: ModelToken[] }[]; rows?: { tokens: ModelToken[] }[][] };

function visitInline(tokens: readonly ModelToken[] | undefined, found: (record: RecordLink) => void, hosts: readonly string[]) {
  for (const token of tokens ?? []) {
    if (token.type === 'link' && token.href) {
      const record = recordOf(token.href, token.text ?? null, hosts);
      if (record) found(record);
      continue;
    }
    if (token.type === 'codespan' || token.type === 'code') continue;
    if (token.type === 'text' && !token.tokens?.length && token.text) {
      for (const part of splitHandles(token.text)) {
        if (part.type !== 'handle') continue;
        const record = recordOf(part.href, null, hosts);
        if (record) found(record);
      }
    }
    if (token.tokens) visitInline(token.tokens, found, hosts);
    for (const item of token.items ?? []) visitInline(item.tokens, found, hosts);
    for (const cell of token.header ?? []) visitInline(cell.tokens, found, hosts);
    for (const row of token.rows ?? []) for (const cell of row) visitInline(cell.tokens, found, hosts);
  }
}

/**
 * For each top-level block, the records first named in it: each record gets
 * one card, right after the block that names it first, and at most eight in all.
 */
export function recordsByBlock(tokens: readonly ModelToken[], hosts: readonly string[]): RecordLink[][] {
  const seen = new Map<string, RecordLink>();
  return tokens.map((token) => {
    const here: RecordLink[] = [];
    visitInline([token], (record) => {
      const key = recordKey(record);
      const known = seen.get(key);
      if (known) {
        // A later mention may carry the words the first lacked.
        if (!known.label && record.label) known.label = record.label;
        return;
      }
      if (seen.size >= MAX_RECORD_CARDS) return;
      const copy = { ...record };
      seen.set(key, copy);
      here.push(copy);
    }, hosts);
    return here;
  });
}

/**
 * Whether a paragraph says nothing but its record links (an address on its
 * own line, a list of handles) and every one of them has a card (`carded`,
 * keys from `recordKey`): the cards say it all, so the line is not drawn. A
 * record past the eighth card, or with cards turned off, keeps its line.
 */
export function onlyRecords(tokens: readonly ModelToken[] | undefined, hosts: readonly string[], carded: ReadonlySet<string>): boolean {
  let records = 0;
  const has = (record: RecordLink | null) => {
    if (!record || !carded.has(recordKey(record))) return false;
    records += 1;
    return true;
  };
  for (const token of tokens ?? []) {
    if (token.type === 'link' && token.href) {
      if (has(recordOf(token.href, token.text ?? null, hosts))) continue;
      return false;
    }
    if (token.type === 'br') continue;
    if (token.type === 'text' && !token.tokens?.length) {
      for (const part of splitHandles(token.text ?? '')) {
        if (part.type === 'handle') {
          if (!has(recordOf(part.href, null, hosts))) return false;
        } else if (/[^\s.,;:!?()[\]\-–—*_|]/.test(part.text)) return false;
      }
      continue;
    }
    return false;
  }
  return records > 0;
}

/** A table as CSV (RFC 4180): a field with a comma, a quote or a line break is quoted, its quotes doubled. */
export function tableAsCsv(header: readonly string[], rows: readonly (readonly string[])[]): string {
  const field = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  return [header, ...rows].map((row) => header.map((_, column) => field((row[column] ?? '').trim())).join(',')).join('\n');
}
