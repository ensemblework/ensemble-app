import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';

import { PAGE_SCHEMA } from './page-doc';

/**
 * Block ids and writing spaces, as the web editor keeps them (`packages/shared-types/src/page-blocks.ts`
 * in ensemblework/ensemble; build doc D2). Every block that can sit at the top of a page has a
 * `blockId`, which ink anchors to; a paragraph may have a `space`, a writing space's height in column
 * widths, shown here as blank room (editor.css). After each change typed here, blocks without an id
 * get one and a copied id is renamed on its later copy, except that an empty line directly followed
 * by a copy with words keeps neither (Enter at the start of a line: the words keep the id). The
 * server keeps the same rules on every save. The phone shows no ink yet.
 */
export const BLOCK_ID_ATTR = 'blockId';
export const SPACE_ATTR = 'space';
const SPACE_MIN = 0.05;
const SPACE_MAX = 10;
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
const summaries = new WeakMap<ProseMirrorNode, Summary>();

/** The ids in a block at any depth, and whether it holds no malformed id or space. */
function summarize(node: ProseMirrorNode): Summary {
  const cached = summaries.get(node);
  if (cached) return cached;
  const ids: string[] = [];
  let clean = true;
  const id = node.attrs[BLOCK_ID_ATTR];
  if (isBlockId(id)) ids.push(id);
  else if (id !== undefined && id !== null) clean = false;
  const space = node.attrs[SPACE_ATTR];
  if (space !== undefined && space !== null && spaceHeight(space) !== space) clean = false;
  if (!node.isLeaf) {
    node.forEach((child) => {
      if (child.isText) return;
      const inner = summarize(child);
      ids.push(...inner.ids);
      if (!inner.clean) clean = false;
    });
  }
  const summary = { ids, clean };
  summaries.set(node, summary);
  return summary;
}

/** Whether `doc` already follows the rules: about one look per top-level block on each keystroke. */
function followsRules(doc: ProseMirrorNode): boolean {
  const seen = new Set<string>();
  let ok = true;
  doc.forEach((top) => {
    if (!ok) return;
    if (Object.prototype.hasOwnProperty.call(top.attrs, BLOCK_ID_ATTR) && !isBlockId(top.attrs[BLOCK_ID_ATTR])) ok = false;
    const summary = summarize(top);
    if (!summary.clean) ok = false;
    for (const id of summary.ids) {
      if (seen.has(id)) ok = false;
      seen.add(id);
    }
  });
  return ok;
}

/** The attribute changes that make `doc` follow the rules, as positions for `setNodeAttribute`. */
export function blockAttrChanges(doc: ProseMirrorNode, newId: () => string = newBlockId): BlockAttrChange[] {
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
      else if (top) {
        const made = fresh();
        seen.add(made);
        changes.push({ pos, attr: BLOCK_ID_ATTR, value: made });
      } else if (id !== null && id !== undefined) changes.push({ pos, attr: BLOCK_ID_ATTR, value: null });
    }
    const space = node.attrs[SPACE_ATTR];
    if (space !== null && space !== undefined && spaceHeight(space) !== space) changes.push({ pos, attr: SPACE_ATTR, value: spaceHeight(space) });
    if (!node.isLeaf) node.forEach((child, offset) => visit(child, pos + 1 + offset, -1));
  };
  doc.forEach((node, offset, index) => visit(node, offset, index));
  return changes;
}

/** Changes typed here, as opposed to a document loaded or set without saving. */
const typedHere = (tr: Transaction) => tr.docChanged && !tr.getMeta('preventUpdate');

export const BlockIds = Extension.create({
  name: 'blockIds',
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
      appendTransaction(transactions, _old, state) {
        if (!transactions.some(typedHere)) return null;
        const changes = blockAttrChanges(state.doc);
        if (!changes.length) return null;
        const tr = state.tr;
        for (const change of changes) tr.setNodeAttribute(change.pos, change.attr, change.value);
        return tr;
      },
    }),
  ],
});
