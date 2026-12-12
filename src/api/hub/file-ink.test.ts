import { mockFileDrawApi } from '@/mocks/file-annotate';

import type { DrawApi, DrawingTarget } from './drawing';
import type { StoredElement } from './drawing-merge';
import { memoryOutbox } from './drawing-outbox';
import { DrawingSync } from './drawing-sync';
import { annotationKind, sharedDocumentReads } from './file-ink';

/**
 * A file's ink (`/api/drawings/file/:id`): one drawing page per source page, each page's sync finding its own by
 * `sourcePageIndex`, the drawing opened on the first stroke with every page's size, and every page's sync sharing
 * one read of the file's drawing.
 */

const stroke = (id: string, x = 10): StoredElement => ({ id, type: 'freedraw', version: 1, versionNonce: 5, index: 'a0', isDeleted: false, x, y: 20, points: [[0, 0], [3, 4]] });
const SIZES = [
  { width: 612, height: 792 },
  { width: 612, height: 792 },
  { width: 792, height: 612 },
];

async function settle() {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
  await new Promise((done) => setTimeout(done, 0));
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

/** The mock file API with every call noted. */
function counted(api: DrawApi) {
  const calls: string[] = [];
  const wrapped: DrawApi = {
    document: (target) => (calls.push(`document ${target.id}`), api.document(target)),
    open: (target, pages) => (calls.push(`open ${target.id} ${pages?.length ?? 'none'}`), api.open(target, pages)),
    page: (target, pageId) => (calls.push(`page ${pageId}`), api.page(target, pageId)),
    changes: (target, pageId, since) => (calls.push(`changes ${pageId}`), api.changes(target, pageId, since)),
    write: (target, pageId, body) => (calls.push(`write ${pageId} ${body.elements.map((element) => element.id).join(',')}`), api.write(target, pageId, body)),
    background: (target, background) => api.background(target, background),
  };
  return { api: wrapped, calls };
}

function pageSync(fileId: string, pageIndex: number, api: DrawApi, sizes: () => typeof SIZES | undefined = () => SIZES) {
  return new DrawingSync({ target: { kind: 'file', id: fileId }, pageIndex, pageSizes: sizes, scope: 'phone', api, outbox: memoryOutbox(), timers: { set: (run) => setTimeout(run, 0), clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>) } });
}

describe("a file's ink, a page at a time", () => {
  it('opens the drawing with every page size on the first stroke, and writes to its own source page', async () => {
    const { api, calls } = counted(mockFileDrawApi);
    const third = pageSync('file-a', 2, api);
    expect(third.key).toBe('file:file-a:2');
    await third.load();
    expect(third.getSnapshot()).toMatchObject({ loaded: true, document: null, elements: [] });
    third.update([stroke('on-p3')]);
    await settle();
    expect(calls).toEqual(['document file-a', 'open file-a 3', 'page mock-file-ink-file-a-p2', 'write mock-file-ink-file-a-p2 on-p3']);
    expect(third.getSnapshot()).toMatchObject({ status: 'saved', page: { id: 'mock-file-ink-file-a-p2' } });

    // The first page's sync finds its own page, empty; a sync opened again on the third page reads the stroke back.
    const first = pageSync('file-a', 0, api);
    await first.load();
    expect(first.getSnapshot()).toMatchObject({ page: { id: 'mock-file-ink-file-a-p0' }, elements: [] });
    const again = pageSync('file-a', 2, api);
    await again.load();
    expect(again.getSnapshot().elements.map((element) => element.id)).toEqual(['on-p3']);
    for (const sync of [first, third, again]) sync.dispose();
  });

  it("can't make the drawing before the page sizes are known, and keeps the stroke to try again", async () => {
    let sizes: typeof SIZES | undefined;
    const sync = pageSync('file-b', 0, mockFileDrawApi, () => sizes);
    await sync.load();
    sync.update([stroke('early')]);
    await settle();
    expect(sync.getSnapshot()).toMatchObject({ unsent: 1, elements: [expect.objectContaining({ id: 'early' })] });
    expect(sync.getSnapshot().status).not.toBe('saved');
    sizes = SIZES;
    await sync.flush();
    await settle();
    expect(sync.getSnapshot()).toMatchObject({ unsent: 0, status: 'saved' });
    sync.dispose();
  });
});

describe('sharedDocumentReads', () => {
  const file: DrawingTarget = { kind: 'file', id: 'file-c' };

  it("shares one read of the file's drawing among the pages' syncs while it is fresh", async () => {
    await mockFileDrawApi.open(file, SIZES);
    let now = 0;
    const { api, calls } = counted(mockFileDrawApi);
    const shared = sharedDocumentReads(api, 10_000, () => now);
    const [a, b] = await Promise.all([shared.document(file), shared.document(file)]);
    await shared.document(file);
    expect(a).toBe(b);
    expect(calls).toEqual(['document file-c']);
    now = 10_000;
    await shared.document(file);
    expect(calls).toEqual(['document file-c', 'document file-c']);
  });

  it('never keeps a read with no drawing yet, and keeps what opening it answered', async () => {
    const target: DrawingTarget = { kind: 'file', id: 'file-d' };
    const { api, calls } = counted(mockFileDrawApi);
    const shared = sharedDocumentReads(api, 10_000, () => 0);
    expect((await shared.document(target)).document).toBeNull();
    expect((await shared.document(target)).document).toBeNull();
    const opened = await shared.open(target, SIZES);
    expect((await shared.document(target)).document?.id).toBe(opened.document.id);
    expect(calls).toEqual(['document file-d', 'document file-d', 'open file-d 3']);
  });

  it('reads again after a failed read', async () => {
    let fail = true;
    const api: DrawApi = { ...mockFileDrawApi, document: (target) => (fail ? Promise.reject(new Error('offline')) : mockFileDrawApi.document(target)) };
    const shared = sharedDocumentReads(api, 10_000, () => 0);
    await expect(shared.document(file)).rejects.toThrow('offline');
    fail = false;
    expect((await shared.document(file)).document).not.toBeNull();
  });
});

describe('annotationKind', () => {
  const file = (filename: string, mediaType = 'application/octet-stream', format = '') => ({ filename, mediaType, format });
  it('annotates PDFs and raster pictures, as the web does', () => {
    expect(annotationKind(file('brief.pdf', 'application/pdf', 'pdf'))).toBe('pdf');
    expect(annotationKind(file('scan', 'application/pdf'))).toBe('pdf');
    for (const name of ['a.png', 'a.JPG', 'a.jpeg', 'a.gif', 'a.webp', 'a.avif', 'a.bmp']) expect(annotationKind(file(name))).toBe('image');
  });

  it("annotates a PowerPoint deck's slides, as the web does", () => {
    expect(annotationKind(file('deck.pptx'))).toBe('slides');
    expect(annotationKind(file('deck', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'))).toBe('slides');
  });

  it('leaves older slides, documents, vector pictures and text to Quick Look', () => {
    for (const name of ['deck.ppt', 'deck.key', 'notes.docx', 'logo.svg', 'photo.heic', 'scan.tiff', 'data.csv', 'README.md']) expect(annotationKind(file(name))).toBeNull();
  });
});
