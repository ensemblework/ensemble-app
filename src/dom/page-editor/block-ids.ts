import { Extension } from '@tiptap/core';
import { Fragment, Slice, type Node as ProseMirrorNode, type NodeType, type ResolvedPos } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import { ReplaceAroundStep } from '@tiptap/pm/transform';

import { PAGE_SCHEMA } from './page-doc';

/**
 * Block ids and writing spaces, as the web editor keeps them (`packages/shared-types/src/page-blocks.ts`
 * in ensemblework/ensemble; build doc D2). Every block that can sit at the top of a page has a
 * `blockId`, which ink anchors to; a paragraph may have a `space`, a writing space's height in column
 * widths, shown here as blank room (editor.css). After each change typed here, the blocks it touched
 * get an id and a copied id is renamed on its later copy, except that an empty line directly followed
 * by a copy with words keeps neither (Enter at the start of a line: the words keep the id); a pasted
 * copy of a block on the page gets its own id. The server keeps the same rules on every save and names
 * the rest. The phone shows no ink yet.
 */
export const BLOCK_ID_ATTR = 'blockId';
export const SPACE_ATTR = 'space';
/** A writing space's height, in column widths (the web's page-blocks limits). */
export const SPACE_MIN = 0.05;
export const SPACE_MAX = 10;
/** A new writing space's height (Insert space), as the web's `SPACE_DEFAULT`. */
export const SPACE_DEFAULT = 0.4;
const BLOCK_ID = /^[A-Za-z0-9_-]{1,64}$/;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** The node types whose schema has the attribute, read from the web's schema (`page-schema.json`). */
const typesWith = (attr: string) => PAGE_SCHEMA.nodes.filter(([, spec]) => spec.attrs && attr in spec.attrs).map(([name]) => name);
export const BLOCK_TYPES = typesWith(BLOCK_ID_ATTR);
export const SPACE_TYPES = typesWith(SPACE_ATTR);

export function isBlockId(value: unknown): value is string {
  return typeof value === 'string' && BLOCK_ID.test(value);
}

/** A new random block id: 12 letters and digits. */
export function newBlockId(): string {
  let id = '';
  const bytes = new Uint8Array(24);
  while (id.length < 12) {
    crypto.getRandomValues(bytes);
    for (const byte of bytes) if (byte < 248 && id.length < 12) id += ALPHABET[byte % 62];
  }
  return id;
}

/** A writing space's height as stored, or null for a value that is not one. */
export function spaceHeight(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return Math.round(Math.min(SPACE_MAX, Math.max(SPACE_MIN, value)) * 10_000) / 10_000;
}

export type BlockAttrChange = { pos: number; attr: string; value: string | number | null };

const isEmptyLine = (node: ProseMirrorNode) => node.childCount === 0 && (node.type.name === 'paragraph' || node.type.name === 'heading');

type Summary = { ids: readonly string[]; clean: boolean };
/** ProseMirror nodes never change, so a block's summary is kept for as long as the block is. */
const summaries = { top: new WeakMap<ProseMirrorNode, Summary>(), nested: new WeakMap<ProseMirrorNode, Summary>() };

/**
 * The ids in a block at any depth, and whether it holds no malformed id or space. A space is a top-level
 * paragraph's only: one below the top (a space turned into a list, or pasted into a quote) is not clean.
 */
function summarize(node: ProseMirrorNode, top: boolean): Summary {
  const cache = top ? summaries.top : summaries.nested;
  const cached = cache.get(node);
  if (cached) return cached;
  const ids: string[] = [];
  let clean = true;
  const id = node.attrs[BLOCK_ID_ATTR];
  if (isBlockId(id)) ids.push(id);
  else if (id !== undefined && id !== null) clean = false;
  const space = node.attrs[SPACE_ATTR];
  if (space !== undefined && space !== null && (!top || spaceHeight(space) !== space)) clean = false;
  if (!node.isLeaf) {
    node.forEach((child) => {
      if (child.isText) return;
      const inner = summarize(child, false);
      ids.push(...inner.ids);
      if (!inner.clean) clean = false;
    });
  }
  const summary = { ids, clean };
  cache.set(node, summary);
  return summary;
}

/** Whether `doc` already follows the rules: about one look per top-level block on each keystroke. */
function followsRules(doc: ProseMirrorNode): boolean {
  const seen = new Set<string>();
  let ok = true;
  doc.forEach((top) => {
    if (!ok) return;
    if (Object.prototype.hasOwnProperty.call(top.attrs, BLOCK_ID_ATTR) && !isBlockId(top.attrs[BLOCK_ID_ATTR])) ok = false;
    const summary = summarize(top, true);
    if (!summary.clean) ok = false;
    for (const id of summary.ids) {
      if (seen.has(id)) ok = false;
      seen.add(id);
    }
  });
  return ok;
}

/**
 * The attribute changes that make `doc` follow the rules, as positions for `setNodeAttribute`. `name`
 * says which top-level blocks without an id get one now (copies are always renamed); the server names the
 * rest when the page is saved.
 */
export function blockAttrChanges(doc: ProseMirrorNode, newId: () => string = newBlockId, name?: (index: number) => boolean): BlockAttrChange[] {
  if (followsRules(doc)) return [];
  const taken = new Set<string>();
  doc.descendants((node) => {
    if (isBlockId(node.attrs[BLOCK_ID_ATTR])) taken.add(node.attrs[BLOCK_ID_ATTR]);
  });
  const yielding = new Set<number>();
  for (let index = 0; index + 1 < doc.childCount; index += 1) {
    const here = doc.child(index);
    const next = doc.child(index + 1);
    const id = here.attrs[BLOCK_ID_ATTR];
    if (isBlockId(id) && id === next.attrs[BLOCK_ID_ATTR] && isEmptyLine(here) && !isEmptyLine(next)) yielding.add(index);
  }
  const fresh = () => {
    let id = newId();
    while (taken.has(id) || !isBlockId(id)) id = newBlockId();
    taken.add(id);
    return id;
  };
  const seen = new Set<string>();
  const changes: BlockAttrChange[] = [];
  const visit = (node: ProseMirrorNode, pos: number, index: number) => {
    const top = index >= 0;
    if (Object.prototype.hasOwnProperty.call(node.attrs, BLOCK_ID_ATTR)) {
      const id = node.attrs[BLOCK_ID_ATTR];
      if (isBlockId(id) && !seen.has(id) && !yielding.has(index)) seen.add(id);
      else if (top && (isBlockId(id) || !name || name(index))) {
        const made = fresh();
        seen.add(made);
        changes.push({ pos, attr: BLOCK_ID_ATTR, value: made });
        // The renamed half of a split writing space is an ordinary line: a space split in the middle stays one.
        const twin = yielding.has(index) ? doc.maybeChild(index + 1) : doc.maybeChild(index - 1);
        if (isBlockId(id) && twin?.attrs[BLOCK_ID_ATTR] === id && spaceHeight(node.attrs[SPACE_ATTR]) !== null && spaceHeight(twin.attrs[SPACE_ATTR]) !== null) {
          changes.push({ pos, attr: SPACE_ATTR, value: null });
          if (!node.isLeaf) node.forEach((child, offset) => visit(child, pos + 1 + offset, -1));
          return;
        }
      } else if (!top && id !== null && id !== undefined) changes.push({ pos, attr: BLOCK_ID_ATTR, value: null });
    }
    // A space is a top-level paragraph's only (as the web's `blockAttrChanges`): below the top it goes.
    const space = node.attrs[SPACE_ATTR];
    if (space !== null && space !== undefined) {
      const height = top ? spaceHeight(space) : null;
      if (height !== space) changes.push({ pos, attr: SPACE_ATTR, value: height });
    }
    if (!node.isLeaf) node.forEach((child, offset) => visit(child, pos + 1 + offset, -1));
  };
  doc.forEach((node, offset, index) => visit(node, offset, index));
  return changes;
}

/** Changes typed here, as opposed to a document loaded or set without saving. */
const typedHere = (tr: Transaction) => tr.docChanged && !tr.getMeta('preventUpdate');

/** The first line in a block (itself, when it is one) and where its content starts. */
function firstLine(node: ProseMirrorNode, pos: number): { line: ProseMirrorNode; at: number } {
  if (node.isTextblock) return { line: node, at: pos + 1 };
  let found: { line: ProseMirrorNode; at: number } | null = null;
  node.descendants((child, offset) => {
    if (found) return false;
    if (child.isTextblock) found = { line: child, at: pos + 1 + offset + 1 };
    return !found;
  });
  return found ?? { line: node, at: pos + 1 };
}

/**
 * Whether a block's content came through the change (as the web editor), read from the change's steps and not
 * from the words: the start of its first line is never deleted across, or a step that deletes across it puts the
 * same line back. Wrapping, lifting, a block type changed and a Markdown shortcut taking its characters all keep
 * it; deleting the block does not, whatever the block that takes its place says.
 */
function survives(transactions: readonly Transaction[], old: ProseMirrorNode, pos: number): boolean {
  const block = old.nodeAt(pos);
  if (!block) return false;
  const { line, at } = firstLine(block, pos);
  let mapped = at;
  for (const tr of transactions) {
    for (const step of tr.steps) {
      const result = step.getMap().mapResult(mapped, 1);
      if (result.deletedAcross) {
        const slice = (step as { slice?: Slice }).slice;
        let back = false;
        slice?.content.descendants((child) => {
          if (child.type === line.type && child.content.eq(line.content)) back = true;
          return !back;
        });
        if (!back) return false;
      }
      mapped = result.pos;
    }
  }
  return true;
}

/**
 * A top-level block made anew from another keeps that block's id (as the web editor): a line turned into a list,
 * a quote, a check list or a toggle (the new wrapper takes the id; the line inside gives it up), a list lifted into
 * lines (the first line takes it), a heading by "# ", clearNodes. An id that left the top level in the change goes
 * to the new unnamed top-level block where its old block's start maps to, when the old block's content came
 * through the change (`survives`).
 */
function carriedIds(transactions: readonly Transaction[], old: ProseMirrorNode, doc: ProseMirrorNode): { pos: number; id: string }[] {
  const now = new Set<string>();
  doc.forEach((node) => {
    const id = node.attrs[BLOCK_ID_ATTR];
    if (isBlockId(id)) now.add(id);
  });
  const gone: { id: string; pos: number }[] = [];
  old.forEach((node, offset) => {
    const id = node.attrs[BLOCK_ID_ATTR];
    if (isBlockId(id) && !now.has(id)) gone.push({ id, pos: offset });
  });
  const carried: { pos: number; id: string }[] = [];
  const taken = new Set<number>();
  for (const { id, pos } of gone) {
    let mapped = pos;
    for (const tr of transactions) mapped = tr.mapping.map(mapped, 1);
    if (mapped >= doc.content.size) continue;
    const $pos = doc.resolve(mapped);
    const index = $pos.index(0);
    if (index >= doc.childCount || taken.has(index)) continue;
    const node = doc.child(index);
    if (!Object.prototype.hasOwnProperty.call(node.attrs, BLOCK_ID_ATTR) || isBlockId(node.attrs[BLOCK_ID_ATTR])) continue;
    // Only a block whose content came through: a deleted block's id never passes to the line in its place.
    if (!survives(transactions, old, pos)) continue;
    taken.add(index);
    carried.push({ pos: $pos.posAtIndex(index, 0), id });
  }
  return carried;
}

/**
 * An appended change keeps what the change it follows set for the next keystroke: the stored marks (Enter at
 * the end of a bold line goes on in bold; a step clears them) and an input rule's undo (Backspace right after
 * "# " or "- " gives the characters back; the input rules drop it on any other change to the document).
 */
function following(tr: Transaction, transactions: readonly Transaction[], state: EditorState): Transaction {
  tr.setStoredMarks(state.storedMarks);
  for (const plugin of state.plugins) {
    if (!(plugin.spec as { isInputRules?: boolean }).isInputRules) continue;
    let undoable: unknown;
    for (const each of transactions) undoable = each.getMeta(plugin) ?? undoable;
    if (undoable) tr.setMeta(plugin, undoable);
  }
  return tr;
}

/**
 * A pasted slice's open start merges into the blocks around the caret when its markup is theirs (ProseMirror's
 * `sameMarkup`, which keeps a defining wrapper such as a quote otherwise): words copied from a quote and pasted
 * into a quote line join that quote. Ids and spaces must not stop it, so an open-start node whose other
 * attributes match the caret's ancestor of its type takes that ancestor's id and space (as the web editor).
 */
const INK = new Set<string>([BLOCK_ID_ATTR, SPACE_ATTR]);
function mergeable(slice: Slice, $from: ResolvedPos): Slice {
  const chain: ProseMirrorNode[] = [];
  for (let content = slice.content, depth = 0; depth < slice.openStart && content.firstChild; depth += 1) {
    chain.push(content.firstChild);
    content = content.firstChild.content;
  }
  const attrsFor = (node: ProseMirrorNode): Record<string, unknown> | null => {
    for (let depth = $from.depth; depth > 0; depth -= 1) {
      const target = $from.node(depth);
      if (target.type !== node.type) continue;
      const names = Object.keys(node.attrs);
      if (names.some((name) => !INK.has(name) && node.attrs[name] !== target.attrs[name])) return null;
      if (names.every((name) => node.attrs[name] === target.attrs[name])) return null;
      return { ...node.attrs, ...Object.fromEntries(names.filter((name) => INK.has(name)).map((name) => [name, target.attrs[name]])) };
    }
    return null;
  };
  const fixed = chain.map(attrsFor);
  if (!fixed.some(Boolean)) return slice;
  const rebuild = (content: Fragment, level: number): Fragment => {
    const first = content.firstChild;
    if (!first || level >= chain.length) return content;
    const inner = rebuild(first.content, level + 1);
    const attrs = fixed[level];
    const next = attrs ? first.type.create(attrs, inner, first.marks) : inner === first.content ? first : first.copy(inner);
    return content.replaceChild(0, next);
  };
  return new Slice(rebuild(slice.content, 0), slice.openStart, slice.openEnd);
}

/** Naming a block that had no id (with the space its split leaves behind), apart from every other fix. */
function sorted(changes: readonly BlockAttrChange[], doc: ProseMirrorNode): { namings: BlockAttrChange[]; renames: BlockAttrChange[] } {
  const named = new Set(changes.filter((change) => change.attr === BLOCK_ID_ATTR && !isBlockId(doc.nodeAt(change.pos)?.attrs[BLOCK_ID_ATTR])).map((change) => change.pos));
  return { namings: changes.filter((change) => named.has(change.pos)), renames: changes.filter((change) => !named.has(change.pos)) };
}

/** The indices of the top-level blocks in `doc` that the typed transactions changed. */
function touchedBlocks(transactions: readonly Transaction[], doc: ProseMirrorNode): Set<number> {
  const ranges: [number, number][] = [];
  transactions.forEach((tr, at) => {
    if (!typedHere(tr)) return;
    const maps = tr.mapping.maps;
    const forward = (index: number, start: number, end: number) => {
      let from = start;
      let to = end;
      for (let next = index + 1; next < maps.length; next += 1) {
        from = maps[next]!.map(from, -1);
        to = maps[next]!.map(to, 1);
      }
      for (const later of transactions.slice(at + 1)) {
        from = later.mapping.map(from, -1);
        to = later.mapping.map(to, 1);
      }
      ranges.push([from, to]);
    };
    maps.forEach((map, index) => {
      map.forEach((_oldStart, _oldEnd, newStart, newEnd) => forward(index, newStart, newEnd));
      // A wrap or a lift maps only its edges; what moved between them (a rule lifted out of a list) is touched too.
      const step = tr.steps[index];
      if (step instanceof ReplaceAroundStep) forward(index, map.map(step.from, -1), map.map(step.to, 1));
    });
  });
  const touched = new Set<number>();
  doc.forEach((node, offset, index) => {
    if (ranges.some(([from, to]) => from <= offset + node.nodeSize && to >= offset)) touched.add(index);
  });
  return touched;
}

/**
 * The ink attributes a block keeps as it turns into another kind: its id, and its space when it stays a
 * paragraph. For `setBlockType`'s attribute function, so ink anchored to the block stays on it (as the web).
 */
export function keepInk(type: NodeType, extra: Record<string, unknown> = {}): (node: ProseMirrorNode) => Record<string, unknown> {
  return (node) => {
    const attrs: Record<string, unknown> = { ...extra };
    for (const name of [BLOCK_ID_ATTR, SPACE_ATTR]) if (name in (type.spec.attrs ?? {})) attrs[name] = node.attrs[name] ?? null;
    return attrs;
  };
}

export const BlockIds = Extension.create({
  name: 'blockIds',
  addCommands: () => ({
    // StarterKit's setParagraph (Ctrl+Alt+0) gives several blocks no attributes, and a paragraph with an id never
    // has the markup of none: headings and code turn into lines keeping their ids, and lines that are all
    // paragraphs already leave their lists and quotes (clearNodes), as before ids.
    setParagraph:
      () =>
      ({ state, tr, dispatch, commands }) => {
        const paragraph = state.schema.nodes.paragraph;
        if (!paragraph) return false;
        let applicable = false;
        for (const range of state.selection.ranges) {
          state.doc.nodesBetween(range.$from.pos, range.$to.pos, (node, pos) => {
            if (applicable) return false;
            if (!node.isTextblock || node.type === paragraph) return undefined;
            const $pos = state.doc.resolve(pos);
            applicable = $pos.parent.canReplaceWith($pos.index(), $pos.index() + 1, paragraph);
            return undefined;
          });
        }
        if (!applicable) return commands.clearNodes();
        if (dispatch) for (const range of state.selection.ranges) tr.setBlockType(range.$from.pos, range.$to.pos, paragraph, keepInk(paragraph));
        return true;
      },
  }),
  addGlobalAttributes: () => [
    {
      types: BLOCK_TYPES,
      attributes: {
        [BLOCK_ID_ATTR]: {
          default: null,
          // A split copies the id; the plugin below decides which half keeps it.
          keepOnSplit: true,
          parseHTML: (element) => {
            const id = element.getAttribute('data-block-id');
            return isBlockId(id) ? id : null;
          },
          renderHTML: (attributes) => (isBlockId(attributes[BLOCK_ID_ATTR]) ? { 'data-block-id': attributes[BLOCK_ID_ATTR] } : {}),
        },
      },
    },
    {
      types: SPACE_TYPES,
      attributes: {
        [SPACE_ATTR]: {
          default: null,
          keepOnSplit: false,
          parseHTML: (element) => spaceHeight(Number(element.getAttribute('data-space'))),
          renderHTML: (attributes) => {
            const space = spaceHeight(attributes[SPACE_ATTR]);
            // `--space` sets the room's height (editor.css).
            return space === null ? {} : { 'data-space': String(space), style: `--space: ${space}` };
          },
        },
      },
    },
  ],
  addProseMirrorPlugins: () => [
    new Plugin({
      key: new PluginKey('blockIds'),
      // Only the blocks the typed change touched are named (the server names the rest when the page is
      // saved), outside the undo history, so Undo never strips an id that would then be given out anew.
      appendTransaction(transactions, old, state) {
        if (!transactions.some(typedHere)) return null;
        const tr = state.tr;
        for (const { pos, id } of carriedIds(transactions, old.doc, state.doc)) tr.setNodeAttribute(pos, BLOCK_ID_ATTR, id);
        const touched = touchedBlocks(transactions, tr.doc);
        const { namings } = sorted(blockAttrChanges(tr.doc, newBlockId, (index) => touched.has(index)), tr.doc);
        for (const change of namings) tr.setNodeAttribute(change.pos, change.attr, change.value);
        if (!tr.docChanged) return null;
        // Out of the undo history, and invisible to it: an id moves no position, and without collaboration the
        // history misplaces an Undo's steps around the map-only items it would otherwise record mid-change.
        const history = (state as unknown as Record<string, unknown>)['history$'];
        return history ? following(tr, transactions, state).setMeta('history$', { redo: false, historyState: history }) : following(tr, transactions, state).setMeta('addToHistory', false);
      },
      props: {
        // A pasted copy of a block on this page gets its own id; a block cut and pasted keeps its id and its ink.
        transformPasted(slice, view) {
          const ids = new Set<string>();
          view.state.doc.descendants((node) => {
            if (isBlockId(node.attrs[BLOCK_ID_ATTR])) ids.add(node.attrs[BLOCK_ID_ATTR]);
            return true;
          });
          if (!ids.size) return mergeable(slice, view.state.selection.$from);
          const strip = (fragment: Fragment): Fragment => {
            const nodes: ProseMirrorNode[] = [];
            let changed = false;
            fragment.forEach((node) => {
              let next = node;
              if (isBlockId(node.attrs[BLOCK_ID_ATTR]) && ids.has(node.attrs[BLOCK_ID_ATTR])) next = node.type.create({ ...node.attrs, [BLOCK_ID_ATTR]: null }, node.content, node.marks);
              if (!next.isLeaf && next.childCount) {
                const content = strip(next.content);
                if (content !== next.content) next = next.copy(content);
              }
              if (next !== node) changed = true;
              nodes.push(next);
            });
            return changed ? Fragment.fromArray(nodes) : fragment;
          };
          const content = strip(slice.content);
          return mergeable(content === slice.content ? slice : new Slice(content, slice.openStart, slice.openEnd), view.state.selection.$from);
        },
      },
    }),
    new Plugin({
      key: new PluginKey('blockRenames'),
      // A copy's new id (a paste, the empty half of a split) and a space taken off are part of the change
      // they follow: Undo takes them back with it, so the joined line keeps its id and a space its room.
      appendTransaction(transactions, _old, state) {
        if (!transactions.some(typedHere)) return null;
        const { renames } = sorted(blockAttrChanges(state.doc, newBlockId, () => false), state.doc);
        if (!renames.length) return null;
        const tr = state.tr;
        for (const change of renames) tr.setNodeAttribute(change.pos, change.attr, change.value);
        return following(tr, transactions, state);
      },
    }),
  ],
});
