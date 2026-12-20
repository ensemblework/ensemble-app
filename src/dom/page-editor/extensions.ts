import { Extension, Mark, Node, mergeAttributes } from '@tiptap/core';
import { Link } from '@tiptap/extension-link';
import { Placeholder } from '@tiptap/extension-placeholder';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { StarterKit } from '@tiptap/starter-kit';

import { InkUndo } from '@/vendor/page-ink/ink-undo';

import type { PageMentionTarget, PageSuggestion } from './commands';
import { BlockIds } from './block-ids';
import { Highlight } from './highlight';
import { SoftHistory, SoftHistoryInput } from './soft-history';
import { pageSuggestions } from './suggestions';
import { WritingSpace } from './writing-space';
import { EXTRA_ATTR, OPAQUE_BLOCK, OPAQUE_INLINE, OPAQUE_MARK, PAGE_SCHEMA, type PageNode } from './page-doc';

/**
 * The page editor's TipTap extensions. They build the same ProseMirror schema as the web editor
 * (`apps/hub-web/components/editor/extensions.ts` in ensemblework/ensemble): the same node and
 * mark names, content, attributes and defaults, in the same order (`extensions.test.ts` compares
 * it with `page-schema.json`). Rendering is the phone's own: no comments, uploads or live cards.
 * Mentions, page links and images render; editing their targets happens on the web. `@` and `/`
 * use the web's suggestion plugin, with the list drawn natively (`suggestions.ts`).
 *
 * Plus three stand-ins for what the web knows and this copy does not (see `page-doc.ts`), and an
 * `_extra` attribute on every node and mark for unknown attributes.
 */

/** Native actions the rendered nodes call. Read on every call, so they follow the latest props. */
export type EditorHandlers = {
  openMention?: (target: PageMentionTarget) => void;
  openPage?: (pageId: string) => void;
  loadImage?: (fileId: string) => Promise<string>;
  /** `@` or `/` being typed (or null once the caret leaves it). */
  suggest?: (suggestion: PageSuggestion | null) => void;
  /** Whether Insert space is offered (drawings on); spaces already on a page always show, and keep their guard. */
  spacesAllowed?: () => boolean;
};
type Handlers = () => EditorHandlers;

const SVG = 'http://www.w3.org/2000/svg';
/** Monochrome line icons (no emoji in the app's own UI). */
const ICONS = {
  page: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M9 13h6 M9 17h6',
  chevron: 'M9 6l6 6-6 6',
  web: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3a14 14 0 0 1 0 18 M12 3a14 14 0 0 0 0 18',
  agent: 'M4 5h16v14H4z M8 10l2 2-2 2 M13 14h3',
  image: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M15 9.5a1 1 0 1 0 0-.01',
};

function icon(path: string, className = 'pe-icon'): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', className);
  const shape = document.createElementNS(SVG, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const text = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);

/** Tables render as plain tables: the cells' text can be edited; rows and columns on the web. */
const TABLE_ROLES: Record<string, string> = { table: 'table', tableRow: 'row', tableHeader: 'header_cell', tableCell: 'cell' };
const TableRoles = Extension.create({
  name: 'phoneTableRoles',
  extendNodeSchema(extension) {
    const role = TABLE_ROLES[extension.name];
    return role ? { tableRole: role } : {};
  },
});

const cellAttributes = () => ({
  colspan: { default: 1 },
  rowspan: { default: 1 },
  colwidth: { default: null },
  valueType: { default: 'text' },
});

const Table = Node.create({
  name: 'table',
  content: 'tableRow+',
  group: 'block',
  isolating: true,
  parseHTML: () => [{ tag: 'table' }],
  renderHTML: ({ HTMLAttributes }) => ['div', { class: 'pe-table' }, ['table', HTMLAttributes, ['tbody', 0]]],
});
const TableRow = Node.create({
  name: 'tableRow',
  content: '(tableCell | tableHeader)*',
  parseHTML: () => [{ tag: 'tr' }],
  renderHTML: ({ HTMLAttributes }) => ['tr', HTMLAttributes, 0],
});
const spanAttrs = (node: ProseMirrorNode) => ({
  ...(node.attrs.colspan > 1 ? { colspan: node.attrs.colspan } : {}),
  ...(node.attrs.rowspan > 1 ? { rowspan: node.attrs.rowspan } : {}),
});
const TableHeader = Node.create({
  name: 'tableHeader',
  content: 'block+',
  isolating: true,
  addAttributes: cellAttributes,
  parseHTML: () => [{ tag: 'th' }],
  renderHTML: ({ node }) => ['th', spanAttrs(node), 0],
});
const TableCell = Node.create({
  name: 'tableCell',
  content: 'block+',
  isolating: true,
  addAttributes: cellAttributes,
  parseHTML: () => [{ tag: 'td' }],
  renderHTML: ({ node }) => ['td', spanAttrs(node), 0],
});

const Underline = Mark.create({
  name: 'underline',
  parseHTML: () => [{ tag: 'u' }],
  renderHTML: () => ['u', 0],
  addKeyboardShortcuts() {
    return { 'Mod-u': () => this.editor.commands.toggleMark(this.name) };
  },
});

/** Text and background colours from Notion imports (`gray`, `blue_background`, ...). */
const NotionColor = Mark.create({
  name: 'notionColor',
  addAttributes: () => ({ color: { default: 'default' } }),
  parseHTML: () => [{ tag: 'span[data-notion-color]', getAttrs: (el) => ({ color: (el as HTMLElement).getAttribute('data-notion-color') }) }],
  renderHTML: ({ mark }) => ['span', { class: 'pe-color', 'data-color': text(mark.attrs.color, 'default') }, 0],
});

/** Comments are read and written on the web; on the phone the text shows as it is. */
const CommentMark = Mark.create({
  name: 'comment',
  inclusive: false,
  excludes: '',
  addAttributes: () => ({ id: { default: null }, commentId: { default: null } }),
  parseHTML: () => [{ tag: 'span[data-comment-id]' }],
  renderHTML: () => ['span', { class: 'pe-comment' }, 0],
});

function pageLink(handlers: Handlers) {
  return Node.create({
    name: 'pageLink',
    group: 'block',
    atom: true,
    addAttributes: () => ({ pageId: { default: null }, externalPageId: { default: null }, label: { default: 'Untitled' } }),
    parseHTML: () => [{ tag: 'a[data-type="pageLink"]' }],
    renderHTML: ({ node, HTMLAttributes }) => ['a', mergeAttributes(HTMLAttributes, { 'data-type': 'pageLink' }), text(node.attrs.label, 'Untitled')],
    addNodeView: () => ({ node }) => {
      const dom = element('div', 'pe-pagelink');
      dom.contentEditable = 'false';
      const label = element('span', 'pe-pagelink-label', text(node.attrs.label, 'Untitled') || 'Untitled');
      dom.append(icon(ICONS.page), label);
      const pageId = text(node.attrs.pageId);
      if (pageId) {
        dom.setAttribute('role', 'link');
        dom.addEventListener('click', () => handlers().openPage?.(pageId));
      } else {
        dom.classList.add('pe-muted');
      }
      return { dom };
    },
  });
}

function mention(handlers: Handlers) {
  return Node.create({
    name: 'mention',
    // The web's mention comes from TipTap's Mention extension, which sits right after `paragraph`.
    priority: 101,
    group: 'inline',
    inline: true,
    atom: true,
    selectable: false,
    addAttributes: () => ({ id: { default: null }, label: { default: null }, kind: { default: 'people' }, height: { default: null } }),
    parseHTML: () => [{ tag: 'a.mention[data-id]' }],
    renderHTML: ({ node }) => ['span', { class: 'pe-mention' }, `@${text(node.attrs.label)}`],
    renderText: ({ node }) => `@${text(node.attrs.label)}`,
    addNodeView: () => ({ node }) => {
      const dom = element('span', 'pe-mention');
      dom.contentEditable = 'false';
      dom.dataset.kind = text(node.attrs.kind);
      dom.append(element('span', 'pe-mention-at', '@'), text(node.attrs.label));
      const target = { kind: text(node.attrs.kind, 'people'), id: text(node.attrs.id), label: text(node.attrs.label) };
      if (target.id) dom.addEventListener('click', () => handlers().openMention?.(target));
      return { dom };
    },
  });
}

const SAFE_SRC = /^(https?:|data:image\/)/i;

function pageImage(handlers: Handlers) {
  return Node.create({
    name: 'image',
    group: 'block',
    atom: true,
    addAttributes: () => ({
      src: { default: null },
      alt: { default: '' },
      fileId: { default: null },
      width: { default: null },
      align: { default: 'center' },
      naturalWidth: { default: null },
      naturalHeight: { default: null },
    }),
    parseHTML: () => [{ tag: 'img[src]' }],
    renderHTML: ({ HTMLAttributes }) => ['img', HTMLAttributes],
    addNodeView: () => ({ node }) => {
      const dom = element('figure', 'pe-image');
      dom.contentEditable = 'false';
      dom.dataset.align = text(node.attrs.align, 'center');
      const img = element('img', 'pe-image-img');
      img.alt = text(node.attrs.alt);
      const width = typeof node.attrs.width === 'number' ? node.attrs.width : null;
      const naturalWidth = typeof node.attrs.naturalWidth === 'number' ? node.attrs.naturalWidth : null;
      const naturalHeight = typeof node.attrs.naturalHeight === 'number' ? node.attrs.naturalHeight : null;
      if (width) img.style.width = `${width}%`;
      else if (naturalWidth) img.style.width = `min(100%, ${naturalWidth}px)`;
      if (naturalWidth && naturalHeight) img.style.aspectRatio = `${naturalWidth} / ${naturalHeight}`;
      dom.append(img);
      const failed = () => {
        img.remove();
        const note = element('div', 'pe-image-missing');
        note.append(icon(ICONS.image), element('span', '', img.alt ? `Image couldn't load: ${img.alt}` : "Image couldn't load"));
        dom.append(note);
      };
      img.addEventListener('error', failed, { once: true });
      const fileId = text(node.attrs.fileId);
      const src = text(node.attrs.src);
      if (fileId) {
        const load = handlers().loadImage;
        if (load) {
          load(fileId).then((uri) => {
            img.src = uri;
          }, failed);
        } else {
          failed();
        }
      } else if (SAFE_SRC.test(src)) {
        img.src = src;
      } else {
        failed();
      }
      return { dom };
    },
  });
}

const ToggleBlock = Node.create({
  name: 'toggleBlock',
  content: '(paragraph | heading) block*',
  group: 'block',
  defining: true,
  addAttributes: () => ({ collapsed: { default: false } }),
  parseHTML: () => [{ tag: 'div[data-type="toggleBlock"]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'toggleBlock' }), 0],
  addNodeView() {
    const editor = this.editor;
    return ({ node, getPos }) => {
      let current = node;
      const dom = element('div', 'pe-toggle');
      const button = element('button', 'pe-toggle-button');
      button.type = 'button';
      button.contentEditable = 'false';
      button.setAttribute('aria-label', 'Show or hide');
      button.append(icon(ICONS.chevron));
      const body = element('div', 'pe-toggle-body');
      dom.append(button, body);
      const show = (collapsed: boolean) => {
        dom.dataset.collapsed = String(collapsed);
        button.setAttribute('aria-expanded', String(!collapsed));
      };
      show(Boolean(node.attrs.collapsed));
      button.addEventListener('click', (event) => {
        event.preventDefault();
        const pos = getPos();
        const collapsed = !current.attrs.collapsed;
        // Folding saves with the page, as on the web; a read-only page folds on screen only.
        if (editor.isEditable && typeof pos === 'number') {
          editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, collapsed }));
        } else {
          current = current.type.create({ ...current.attrs, collapsed }, current.content);
          show(collapsed);
        }
      });
      return {
        dom,
        contentDOM: body,
        update: (next) => {
          if (next.type !== node.type) return false;
          current = next;
          show(Boolean(next.attrs.collapsed));
          return true;
        },
        stopEvent: (event) => button.contains(event.target as globalThis.Node),
        ignoreMutation: (mutation) => mutation.type === 'attributes' && (mutation.target === dom || button.contains(mutation.target)),
      };
    };
  },
});

/** An agent's output on the page. Agent output is view-only on the phone. */
const AgentBlock = Node.create({
  name: 'agentBlock',
  content: 'block+',
  group: 'block',
  defining: true,
  isolating: true,
  addAttributes: () => ({
    jobId: { default: null },
    runId: { default: null },
    model: { default: '' },
    title: { default: '' },
    at: { default: null },
    fingerprint: { default: null },
    source: { default: '' },
    engine: { default: '' },
    threadId: { default: null },
    folder: { default: '' },
    computer: { default: '' },
  }),
  parseHTML: () => [{ tag: 'div[data-type="agentBlock"]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'agentBlock' }), 0],
  addNodeView: () => ({ node }) => {
    const dom = element('div', 'pe-agent');
    const head = element('div', 'pe-agent-head');
    head.contentEditable = 'false';
    const title = text(node.attrs.title) || 'Agent output';
    const model = text(node.attrs.model);
    head.append(icon(ICONS.agent), element('span', 'pe-agent-title', title));
    if (model) head.append(element('span', 'pe-agent-model', model));
    const body = element('div', 'pe-agent-body');
    body.contentEditable = 'false';
    dom.append(head, body);
    return { dom, contentDOM: body, update: (next) => next.type === node.type && next.attrs.title === node.attrs.title && next.attrs.model === node.attrs.model };
  },
});

const EnsembleReply = Node.create({
  name: 'ensembleReply',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes: () => ({
    threadId: { default: null },
    prompt: { default: '' },
    pageKind: { default: 'task' },
    pageId: { default: '' },
    attachedCalls: { default: [] },
  }),
  parseHTML: () => [{ tag: 'div[data-type="ensembleReply"]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'ensembleReply' })],
  addNodeView: () => ({ node }) => {
    const dom = element('div', 'pe-reply');
    dom.contentEditable = 'false';
    dom.append(element('div', 'pe-reply-title', 'Ensemble reply'));
    const prompt = text(node.attrs.prompt);
    if (prompt) dom.append(element('div', 'pe-reply-prompt', prompt));
    return { dom };
  },
});

/** Equations show as their LaTeX source; they are typeset on the web. */
const InlineMath = Node.create({
  name: 'inlineMath',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({ latex: { default: '' }, display: { default: false } }),
  parseHTML: () => [{ tag: 'span[data-latex]' }],
  renderHTML: ({ node }) => ['span', { class: 'pe-math', 'data-latex': text(node.attrs.latex) }, text(node.attrs.latex)],
  renderText: ({ node }) => text(node.attrs.latex),
});
const BlockMath = Node.create({
  name: 'blockMath',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes: () => ({ latex: { default: '' } }),
  parseHTML: () => [{ tag: 'div[data-latex]' }],
  renderHTML: ({ node }) => ['div', { class: 'pe-math-block', 'data-latex': text(node.attrs.latex) }, text(node.attrs.latex)],
});

/** The words inside an unknown node, so its text still reads in the line. */
function plainText(node: PageNode | undefined): string {
  if (!node) return '';
  if (typeof node.text === 'string') return node.text;
  if (typeof node.attrs?.label === 'string') return node.attrs.label;
  return (node.content ?? []).map(plainText).join('');
}

const OpaqueBlock = Node.create({
  name: OPAQUE_BLOCK,
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes: () => ({ json: { default: null, rendered: false } }),
  parseHTML: () => [],
  renderHTML: () => ['div', { class: 'pe-opaque' }],
  addNodeView: () => () => {
    const dom = element('div', 'pe-opaque');
    dom.contentEditable = 'false';
    dom.append(icon(ICONS.web), element('span', '', 'This block shows on the web.'));
    return { dom };
  },
});

const OpaqueInline = Node.create({
  name: OPAQUE_INLINE,
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({ json: { default: null, rendered: false } }),
  parseHTML: () => [],
  renderHTML: () => ['span', { class: 'pe-opaque-inline' }],
  addNodeView: () => ({ node }) => {
    const dom = element('span', 'pe-opaque-inline', plainText(node.attrs.json as PageNode | undefined) || '…');
    dom.contentEditable = 'false';
    return { dom };
  },
});

const OpaqueMark = Mark.create({
  name: OPAQUE_MARK,
  inclusive: false,
  excludes: '',
  addAttributes: () => ({ json: { default: null, rendered: false } }),
  parseHTML: () => [],
  renderHTML: () => ['span', { class: 'pe-opaque-mark' }, 0],
});

const PAGE_TYPES = [
  ...PAGE_SCHEMA.nodes.map(([name]) => name).filter((name) => name !== 'text'),
  ...PAGE_SCHEMA.marks.map(([name]) => name),
];

/** Keeps attributes the web has and this copy of the schema does not (`page-doc.ts`). */
const ExtraAttributes = Extension.create({
  name: 'phoneExtraAttributes',
  addGlobalAttributes: () => [
    {
      types: PAGE_TYPES,
      attributes: { [EXTRA_ATTR]: { default: null, rendered: false, keepOnSplit: true, parseHTML: () => null } },
    },
  ],
});

/**
 * `placeholder`: the hint on the empty line the caret is on. `emptyPlaceholder`: the hint on
 * the first line of a page with nothing in it yet (an invitation to write).
 */
export function pageExtensions(options: { placeholder?: string; emptyPlaceholder?: string; handlers?: Handlers } = {}) {
  const handlers: Handlers = options.handlers ?? (() => ({}));
  const placeholder = options.placeholder ?? 'Write something';
  const emptyPlaceholder = options.emptyPlaceholder ?? placeholder;
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3], HTMLAttributes: { dir: 'auto' } },
      paragraph: { HTMLAttributes: { dir: 'auto' } },
      dropcursor: false,
    }),
    Placeholder.configure({
      placeholder: ({ editor, node }) => (!node.isTextblock ? '' : node.type.name === 'heading' ? 'Heading' : editor.isEmpty ? emptyPlaceholder : placeholder),
    }),
    Link.configure({ openOnClick: false, autolink: true }),
    Table,
    TableRow,
    TableHeader,
    TableCell,
    TaskList,
    TaskItem.configure({ nested: true }),
    pageLink(handlers),
    pageImage(handlers),
    Underline,
    Highlight,
    NotionColor,
    ToggleBlock,
    AgentBlock,
    CommentMark,
    EnsembleReply,
    InlineMath,
    BlockMath,
    mention(handlers),
    OpaqueBlock,
    OpaqueInline,
    OpaqueMark,
    ExtraAttributes,
    BlockIds,
    SoftHistory,
    SoftHistoryInput,
    // ⌘Z after a pen stroke takes the stroke back (inert on a page without ink: nothing registers with it).
    InkUndo,
    // Writing spaces: Insert and Remove space, and deletions beside a space select it first (writing-space.ts).
    WritingSpace.configure({ allowed: () => Boolean(handlers().spacesAllowed?.()) }),
    TableRoles,
    pageSuggestions(() => (suggestion) => handlers().suggest?.(suggestion)),
  ];
}
