import pageSchema from './page-schema.json';

/**
 * Ensemble pages are TipTap / ProseMirror JSON. `page-schema.json` is a copy of
 * `packages/shared-types/src/page-schema.json` in ensemblework/ensemble: the web editor's schema
 * as data (node and mark names, content, attributes). The phone editor builds the same schema
 * (`extensions.ts`, checked by `extensions.test.ts`), so pages round-trip between the two.
 *
 * The web may gain nodes, marks or attributes this copy does not know yet. ProseMirror drops
 * those (or refuses the whole page), so before loading, `toEditorDoc` wraps them:
 * - an unknown node becomes an opaque block or inline atom holding the original JSON,
 * - an unknown mark becomes an opaque mark holding the original JSON,
 * - unknown attributes of a known node or mark go into its `_extra` attribute.
 * `toPageDoc` unwraps them again, and gives back the original JSON of every top-level block
 * the person did not change, so untouched blocks save exactly as they came.
 *
 * Pure functions on plain JSON: no DOM, no ProseMirror. Used inside the editor's web view.
 */

export type PageMark = { type: string; attrs?: Record<string, unknown> };
export type PageNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: PageNode[];
  text?: string;
  marks?: PageMark[];
};
export type PageDocument = { type: 'doc'; content: PageNode[] };

/** The phone's stand-ins. They never leave the editor: `toPageDoc` unwraps them. */
export const OPAQUE_BLOCK = 'phoneUnknownBlock';
export const OPAQUE_INLINE = 'phoneUnknownInline';
export const OPAQUE_MARK = 'phoneUnknownMark';
/** Attributes a known node or mark had that this copy of the schema does not know. */
export const EXTRA_ATTR = '_extra';

export const EMPTY_PAGE: PageDocument = { type: 'doc', content: [{ type: 'paragraph' }] };

type NodeInfo = {
  attrs: Set<string>;
  /**
   * What its children are: `inline` (text and inline atoms), `text` (text only, a code block),
   * `block` (blocks) or `none`. An unknown child can stand in as an opaque inline atom in
   * `inline`, as an opaque block in `block`, and nowhere else.
   */
  children: 'inline' | 'text' | 'block' | 'none';
};
export type SchemaInfo = { nodes: Map<string, NodeInfo>; marks: Map<string, Set<string>> };

export type SchemaSpec = {
  topNode: string;
  nodes: [name: string, spec: { content?: string; attrs?: Record<string, unknown> } & Record<string, unknown>][];
  marks: [name: string, spec: { attrs?: Record<string, unknown> } & Record<string, unknown>][];
};

/** The web editor's schema as data (`page-schema.json`). */
export const PAGE_SCHEMA = pageSchema as unknown as SchemaSpec;

export function schemaInfo(spec: SchemaSpec): SchemaInfo {
  const nodes = new Map<string, NodeInfo>();
  for (const [name, node] of spec.nodes) {
    const content = node.content ?? '';
    // `text*` (a code block) takes text only; `inline*` takes inline atoms too.
    const children = /\binline\b/.test(content) ? 'inline' : /\btext\b/.test(content) ? 'text' : /\bblock\b/.test(content) ? 'block' : 'none';
    nodes.set(name, { attrs: new Set(Object.keys(node.attrs ?? {})), children });
  }
  const marks = new Map<string, Set<string>>();
  for (const [name, mark] of spec.marks) marks.set(name, new Set(Object.keys(mark.attrs ?? {})));
  return { nodes, marks };
}

export const PAGE_SCHEMA_INFO = schemaInfo(PAGE_SCHEMA);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Known attributes stay; the rest go into `_extra`. */
function splitAttrs(attrs: Record<string, unknown> | undefined, known: Set<string>) {
  if (!attrs) return undefined;
  const kept: Record<string, unknown> = {};
  const extra: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(attrs)) (known.has(key) ? kept : extra)[key] = value;
  if (Object.keys(extra).length) kept[EXTRA_ATTR] = extra;
  return Object.keys(kept).length ? kept : undefined;
}

function toEditorMarks(marks: PageMark[] | undefined, info: SchemaInfo): PageMark[] | undefined {
  if (!marks?.length) return undefined;
  const known: PageMark[] = [];
  const opaque: PageMark[] = [];
  for (const mark of marks) {
    const attrs = info.marks.get(mark.type);
    if (!attrs) {
      opaque.push({ type: OPAQUE_MARK, attrs: { json: mark } });
      continue;
    }
    const split = splitAttrs(mark.attrs, attrs);
    known.push(split ? { type: mark.type, attrs: split } : { type: mark.type });
  }
  // ProseMirror wants marks in schema order; the opaque mark comes last in the schema.
  return [...known, ...opaque];
}

const opaque = (type: string, node: PageNode): PageNode => ({ type, attrs: { json: node } });

/**
 * One node for the editor, or null when it cannot sit where it is (an unknown node inside a list,
 * a table row or a code block). The nearest container of blocks above it then keeps that whole
 * child as one opaque block.
 */
function toEditorNode(node: PageNode, place: NodeInfo['children'], info: SchemaInfo): PageNode | null {
  if (node.type === 'text') {
    if (typeof node.text !== 'string' || (place !== 'inline' && place !== 'text')) return null;
    const marks = toEditorMarks(node.marks, info);
    return marks?.length ? { type: 'text', text: node.text, marks } : { type: 'text', text: node.text };
  }
  const known = info.nodes.get(node.type);
  if (!known) {
    if (place === 'inline') return opaque(OPAQUE_INLINE, node);
    if (place === 'block') return opaque(OPAQUE_BLOCK, node);
    return null;
  }
  const out: PageNode = { type: node.type };
  const attrs = splitAttrs(node.attrs, known.attrs);
  if (attrs) out.attrs = attrs;
  if (node.content) {
    const content: PageNode[] = [];
    for (const child of node.content) {
      const converted = toEditorNode(child, known.children, info);
      if (converted) content.push(converted);
      else if (known.children === 'block') content.push(opaque(OPAQUE_BLOCK, child));
      else return null;
    }
    out.content = content;
  }
  const marks = toEditorMarks(node.marks, info);
  if (marks?.length) out.marks = marks;
  return out;
}

/**
 * The page as the editor loads it. `isValid` (the editor's own schema check) catches what the
 * plain walk cannot see, such as a list item that starts with an unknown block: that top-level
 * block is kept whole as one opaque block.
 */
export function toEditorDoc(
  doc: PageDocument | null | undefined,
  options: { info?: SchemaInfo; isValid?: (block: PageNode) => boolean } = {},
): PageDocument {
  const info = options.info ?? PAGE_SCHEMA_INFO;
  const blocks = (doc?.content ?? []).map((block) => {
    const converted = toEditorNode(block, 'block', info);
    if (converted && (!options.isValid || options.isValid(converted))) return converted;
    return opaque(OPAQUE_BLOCK, block);
  });
  return { type: 'doc', content: blocks.length ? blocks : EMPTY_PAGE.content };
}

function fromEditorAttrs(attrs: Record<string, unknown> | undefined) {
  if (!attrs) return undefined;
  const { [EXTRA_ATTR]: extra, ...known } = attrs;
  const merged = isRecord(extra) ? { ...extra, ...known } : known;
  return Object.keys(merged).length ? merged : undefined;
}

function fromEditorMarks(marks: PageMark[] | undefined): PageMark[] | undefined {
  if (!marks?.length) return undefined;
  return marks.map((mark) => {
    if (mark.type === OPAQUE_MARK && isRecord(mark.attrs?.json)) return mark.attrs.json as PageMark;
    const attrs = fromEditorAttrs(mark.attrs);
    return attrs ? { type: mark.type, attrs } : { type: mark.type };
  });
}

/** One node from the editor, as Ensemble stores it. */
export function fromEditorNode(node: PageNode): PageNode {
  if ((node.type === OPAQUE_BLOCK || node.type === OPAQUE_INLINE) && isRecord(node.attrs?.json)) {
    return node.attrs.json as PageNode;
  }
  const out: PageNode = { type: node.type };
  const attrs = fromEditorAttrs(node.attrs);
  if (attrs) out.attrs = attrs;
  if (node.content) out.content = node.content.map(fromEditorNode);
  if (typeof node.text === 'string') out.text = node.text;
  const marks = fromEditorMarks(node.marks);
  if (marks?.length) out.marks = marks;
  return out;
}

/**
 * What each loaded top-level block looked like before the editor touched it, keyed by how the
 * editor shows it. Build it right after loading: `loaded` is the editor's JSON at that moment,
 * block for block the same as `original` (`toEditorDoc` keeps one block per block).
 */
export type Originals = Map<string, PageNode[]>;

const blockKey = (block: PageNode) => JSON.stringify(fromEditorNode(block));

export function rememberOriginals(original: PageDocument | null | undefined, loaded: PageDocument): Originals {
  const originals: Originals = new Map();
  const blocks = original?.content ?? [];
  if (blocks.length !== loaded.content.length) return originals;
  blocks.forEach((block, index) => {
    const key = blockKey(loaded.content[index]!);
    const list = originals.get(key);
    if (list) list.push(block);
    else originals.set(key, [block]);
  });
  return originals;
}

/** The page to save from the editor's JSON: unchanged blocks as they came, changed ones unwrapped. */
export function toPageDoc(editorDoc: PageDocument, originals: Originals = new Map()): PageDocument {
  const used = new Map<string, number>();
  const content = (editorDoc.content ?? []).map((block) => {
    const key = blockKey(block);
    const list = originals.get(key);
    const next = used.get(key) ?? 0;
    if (list && next < list.length) {
      used.set(key, next + 1);
      return list[next]!;
    }
    return fromEditorNode(block);
  });
  return { type: 'doc', content };
}
