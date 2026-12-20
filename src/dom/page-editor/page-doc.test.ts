import { getSchema } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';

import { pageExtensions } from './extensions';
import {
  EMPTY_PAGE,
  OPAQUE_BLOCK,
  OPAQUE_INLINE,
  OPAQUE_MARK,
  rememberOriginals,
  toEditorDoc,
  toPageDoc,
  type PageDocument,
  type PageNode,
} from './page-doc';

const schema = getSchema(pageExtensions());
const isValid = (block: PageNode) => {
  try {
    schema.nodeFromJSON(block).check();
    return true;
  } catch {
    return false;
  }
};

/** What the editor does with a page: load it into ProseMirror, then read it back. */
function load(page: PageDocument | null) {
  const doc = schema.nodeFromJSON(toEditorDoc(page, { isValid }));
  doc.check();
  const loaded = doc.toJSON() as PageDocument;
  return { doc, originals: rememberOriginals(page, loaded) };
}
const save = (doc: ProseMirrorNode, originals: ReturnType<typeof load>['originals']) => toPageDoc(doc.toJSON() as PageDocument, originals);

/** Changes the text of the top-level block at `index`, as typing would. */
function retype(doc: ProseMirrorNode, index: number, next: string) {
  let pos = 0;
  for (let i = 0; i < index; i += 1) pos += doc.child(i).nodeSize;
  const block = doc.child(index);
  return EditorState.create({ doc }).tr.replaceWith(pos + 1, pos + block.nodeSize - 1, schema.text(next)).doc;
}

const page: PageDocument = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Problem' }] },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Columns ' },
        { type: 'text', text: 'scroll', marks: [{ type: 'bold' }, { type: 'highlight', attrs: { color: 'green' } }, { type: 'spoiler', attrs: { reveal: 'tap' } }] },
        { type: 'text', text: ' sideways, see ' },
        { type: 'mention', attrs: { id: 'p1', label: 'Mira', kind: 'people', height: null } },
        { type: 'text', text: ' and ' },
        { type: 'emoji', attrs: { name: 'rocket' } },
        { type: 'text', text: '.' },
      ],
    },
    { type: 'callout', attrs: { tone: 'info' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'From a newer web editor' }] }] },
    {
      type: 'taskList',
      content: [
        { type: 'taskItem', attrs: { checked: true }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Snap one column per swipe' }] }] },
        { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tap feedback on card peek' }] }] },
      ],
    },
    {
      type: 'bulletList',
      content: [
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'one' }] }] },
        { type: 'futureItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'two' }] }] },
      ],
    },
    { type: 'paragraph', attrs: { textAlign: 'center' }, content: [{ type: 'text', text: 'Centred on the web' }] },
    { type: 'pageLink', attrs: { pageId: 'pg-2', externalPageId: null, label: 'Board redesign' } },
    { type: 'image', attrs: { src: null, alt: 'Sketch', fileId: 'f1', width: 50, align: 'center', naturalWidth: 800, naturalHeight: 600 } },
    { type: 'codeBlock', attrs: { language: 'ts' }, content: [{ type: 'text', text: 'const a = 1;' }] },
    { type: 'paragraph' },
  ],
};

describe('loading a page into the editor', () => {
  test('wraps unknown nodes and marks and keeps unknown attributes', () => {
    const editor = toEditorDoc(page, { isValid });
    const paragraph = editor.content[1]!;
    // A highlight is the page's own mark now; a mark from a newer web editor is kept whole.
    expect(paragraph.content![1]!.marks).toEqual([{ type: 'bold' }, { type: 'highlight', attrs: { color: 'green' } }, { type: OPAQUE_MARK, attrs: { json: { type: 'spoiler', attrs: { reveal: 'tap' } } } }]);
    expect(paragraph.content![5]).toEqual({ type: OPAQUE_INLINE, attrs: { json: { type: 'emoji', attrs: { name: 'rocket' } } } });
    expect(editor.content[2]).toEqual({ type: OPAQUE_BLOCK, attrs: { json: page.content[2] } });
    // An unknown list item cannot sit in a list: the whole list is kept as one block.
    expect(editor.content[4]).toEqual({ type: OPAQUE_BLOCK, attrs: { json: page.content[4] } });
    expect(editor.content[5]!.attrs).toEqual({ _extra: { textAlign: 'center' } });
    // Everything the schema knows loads as itself.
    for (const index of [0, 1, 3, 6, 7, 8, 9]) expect(editor.content[index]!.type).toBe(page.content[index]!.type);
  });

  test('an unknown node inside a code block keeps the whole block', () => {
    const code: PageDocument = { type: 'doc', content: [{ type: 'codeBlock', attrs: { language: null }, content: [{ type: 'mystery' }] }] };
    expect(toEditorDoc(code, { isValid }).content[0]).toEqual({ type: OPAQUE_BLOCK, attrs: { json: code.content[0] } });
  });

  test('an empty or missing page opens as one empty line', () => {
    expect(toEditorDoc(null)).toEqual(EMPTY_PAGE);
    expect(toEditorDoc({ type: 'doc', content: [] })).toEqual(EMPTY_PAGE);
  });

  test('a block the schema refuses is kept whole', () => {
    // A list item must start with a paragraph; an unknown first block cannot stand in for it.
    const odd: PageDocument = {
      type: 'doc',
      content: [{ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'mystery' }] }] }],
    };
    expect(toEditorDoc(odd, { isValid }).content[0]).toEqual({ type: OPAQUE_BLOCK, attrs: { json: odd.content[0] } });
  });

  test('an unknown node inside a container of blocks is kept in place', () => {
    const nested: PageDocument = {
      type: 'doc',
      content: [{ type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }] }, { type: 'mystery', attrs: { x: 1 } }] }],
    };
    const loaded = toEditorDoc(nested, { isValid }).content[0]!;
    expect(loaded.type).toBe('blockquote');
    expect(loaded.content![1]).toEqual({ type: OPAQUE_BLOCK, attrs: { json: { type: 'mystery', attrs: { x: 1 } } } });
  });
});

/**
 * A block as saved without the empty ink attributes a changed block carries (`blockId: null`,
 * `space: null`, as the web editor writes them; the editor's plugin names blocks, not these tests).
 */
function withoutEmptyInk(node: unknown): unknown {
  return JSON.parse(
    JSON.stringify(node, (key, value: unknown) => {
      if (key !== 'attrs' || !value || typeof value !== 'object') return value;
      const kept = Object.entries(value).filter(([name, item]) => !((name === 'blockId' || name === 'space') && item === null));
      return kept.length ? Object.fromEntries(kept) : undefined;
    }),
  );
}

describe('saving from the editor', () => {
  test('an untouched page saves exactly as it came', () => {
    const { doc, originals } = load(page);
    expect(save(doc, originals)).toEqual(page);
  });

  test('without the originals, unknown nodes, marks and attributes still come back', () => {
    const { doc } = load(page);
    const saved = save(doc, new Map());
    expect(saved.content[1]!.content![1]!.marks).toEqual([{ type: 'bold' }, { type: 'highlight', attrs: { color: 'green' } }, { type: 'spoiler', attrs: { reveal: 'tap' } }]);
    expect(saved.content[1]!.content![5]).toEqual({ type: 'emoji', attrs: { name: 'rocket' } });
    expect(withoutEmptyInk(saved.content[2])).toEqual(page.content[2]);
    expect(withoutEmptyInk(saved.content[4])).toEqual(page.content[4]);
    expect(withoutEmptyInk(saved.content[5])).toEqual(page.content[5]);
  });

  test('an edited block saves its change and keeps its unknown attributes; the rest stay as they came', () => {
    const { doc, originals } = load(page);
    const edited = retype(doc, 5, 'Centred, edited on the phone');
    const saved = save(edited, originals);
    expect(saved.content[5]).toEqual({ type: 'paragraph', attrs: { textAlign: 'center', blockId: null, space: null }, content: [{ type: 'text', text: 'Centred, edited on the phone' }] });
    saved.content.forEach((block, index) => {
      if (index !== 5) expect(block).toBe(page.content[index]);
    });
  });

  test('a new block saves as the web editor would write it', () => {
    const { doc, originals } = load(EMPTY_PAGE);
    const edited = retype(doc, 0, 'Hello');
    expect(save(edited, originals)).toEqual({ type: 'doc', content: [{ type: 'paragraph', attrs: { blockId: null, space: null }, content: [{ type: 'text', text: 'Hello' }] }] });
  });

  test('two identical blocks each keep their original', () => {
    const twins: PageDocument = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'same' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'same' }] },
      ],
    };
    const { doc, originals } = load(twins);
    const saved = save(doc, originals);
    expect(saved.content[0]).toBe(twins.content[0]);
    expect(saved.content[1]).toBe(twins.content[1]);
  });
});
