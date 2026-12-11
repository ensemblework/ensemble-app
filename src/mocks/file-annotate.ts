/**
 * File annotation mock data (src/screens/more/file-annotate-screen.tsx): the bytes of the mock "Q4-roadmap.pdf"
 * (src/mocks/more.ts, `f-1`), a small three-page PDF made for the mocks (two portrait pages, one landscape), and the
 * drawing API for files in mock mode, one drawing page per source page as the hub keeps them
 * (`/api/drawings/file/:id`, src/api/hub/drawing.ts). No design file: a file's pages are paper on the dark screen.
 */
import type { DrawApi, DrawingDocument, StoredElement } from '@/api/hub/drawing';

const ROADMAP_PDF =
  'JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvRm9udCAvU3VidHlwZSAvVHlwZTEgL0Jhc2VGb250IC9IZWx2ZXRpY2EgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL0xlbmd0aCA1MzMgPj4Kc3RyZWFtCjAuODUgMC44OCAwLjk1IHJnIDAgNzIyIDYxMiA3MCByZSBmCkJUIC9GMSAyMiBUZiAwLjEgMC4xMiAwLjIgcmcgNDggNzQ3IFRkIChRNCByb2FkbWFwKSBUaiBFVApCVCAvRjEgMTMgVGYgMC4xNSAwLjE1IDAuMTUgcmcgNDggNjYzIFRkICgxLiBTaGlwIHRoZSBib2FyZCByZWRlc2lnbiBiZWhpbmQgdGhlIG5ldyB0YWIuKSBUaiBFVApCVCAvRjEgMTMgVGYgMC4xNSAwLjE1IDAuMTUgcmcgNDggNjM5IFRkICgyLiBLZWVwIHRoZSBvbGQgbGlzdCBvbmUgbW9yZSB3ZWVrLikgVGogRVQKQlQgL0YxIDEzIFRmIDAuMTUgMC4xNSAwLjE1IHJnIDQ4IDYxNSBUZCAoMy4gUGhvbmUgYXBwOiBhbm5vdGF0ZSBmaWxlcyBvbiB0aGUgaVBhZC4pIFRqIEVUCkJUIC9GMSAxMyBUZiAwLjE1IDAuMTUgMC4xNSByZyA0OCA1NjcgVGQgKE93bmVyOiBNaXJhIENoZW4pIFRqIEVUCkJUIC9GMSAxMyBUZiAwLjE1IDAuMTUgMC4xNSByZyA0OCA1NDMgVGQgKFJldmlldzogRnJpZGF5KSBUaiBFVAowLjYgMC42IDAuNiBSRyAxIHcgNDggNjAgbSA1NjQgNjAgbCBTCmVuZHN0cmVhbQplbmRvYmoKMyAwIG9iago8PCAvTGVuZ3RoIDU4MyA+PgpzdHJlYW0KMC44NSAwLjg4IDAuOTUgcmcgMCA3MjIgNjEyIDcwIHJlIGYKQlQgL0YxIDIyIFRmIDAuMSAwLjEyIDAuMiByZyA0OCA3NDcgVGQgKE1pbGVzdG9uZXMpIFRqIEVUCkJUIC9GMSAxMyBUZiAwLjE1IDAuMTUgMC4xNSByZyA0OCA2NjMgVGQgKEJvYXJkIHJlZGVzaWduOiBkb25lIHdoZW4gdGhlIG5ldyB0YWIgaXMgdGhlIGRlZmF1bHQuKSBUaiBFVApCVCAvRjEgMTMgVGYgMC4xNSAwLjE1IDAuMTUgcmcgNDggNjM5IFRkIChDb2x1bW4gc3dpcGU6IGRvbmUgd2hlbiBpdCB3b3JrcyBvbmUtaGFuZGVkIG9uIGEgcGhvbmUuKSBUaiBFVApCVCAvRjEgMTMgVGYgMC4xNSAwLjE1IDAuMTUgcmcgNDggNjE1IFRkIChBbm5vdGF0aW9uOiBkb25lIHdoZW4gYSBwZW4gbWFya3MgYSBQREYgb24gYW4gaVBhZC4pIFRqIEVUCkJUIC9GMSAxMyBUZiAwLjE1IDAuMTUgMC4xNSByZyA0OCA1NjcgVGQgKE5vdGVzKSBUaiBFVApCVCAvRjEgMTMgVGYgMC4xNSAwLjE1IDAuMTUgcmcgNDggNTQzIFRkIChXcml0ZSBieSBoYW5kIGFueXdoZXJlIG9uIHRoZXNlIHBhZ2VzLikgVGogRVQKMC42IDAuNiAwLjYgUkcgMSB3IDQ4IDYwIG0gNTY0IDYwIGwgUwplbmRzdHJlYW0KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCAzMjggPj4Kc3RyZWFtCjAuODUgMC44OCAwLjk1IHJnIDAgNTQyIDc5MiA3MCByZSBmCkJUIC9GMSAyMiBUZiAwLjEgMC4xMiAwLjIgcmcgNDggNTY3IFRkIChUaW1lbGluZSAobGFuZHNjYXBlKSkgVGogRVQKQlQgL0YxIDEzIFRmIDAuMTUgMC4xNSAwLjE1IHJnIDQ4IDQ4MyBUZCAoRGVzaWduICA+ICBCdWlsZCAgPiAgQ2hlY2sgb24gYSBkZXZpY2UgID4gIFNoaXApIFRqIEVUCkJUIC9GMSAxMyBUZiAwLjE1IDAuMTUgMC4xNSByZyA0OCA0MzUgVGQgKENpcmNsZSB3aGF0IHNsaXBzLiBVbmRlcmxpbmUgd2hhdCBzaGlwcy4pIFRqIEVUCjAuNiAwLjYgMC42IFJHIDEgdyA0OCA2MCBtIDc0NCA2MCBsIFMKZW5kc3RyZWFtCmVuZG9iago1IDAgb2JqCjw8IC9UeXBlIC9QYWdlIC9QYXJlbnQgOCAwIFIgL01lZGlhQm94IFswIDAgNjEyIDc5Ml0gL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgMSAwIFIgPj4gPj4gL0NvbnRlbnRzIDIgMCBSID4+CmVuZG9iago2IDAgb2JqCjw8IC9UeXBlIC9QYWdlIC9QYXJlbnQgOCAwIFIgL01lZGlhQm94IFswIDAgNjEyIDc5Ml0gL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgMSAwIFIgPj4gPj4gL0NvbnRlbnRzIDMgMCBSID4+CmVuZG9iago3IDAgb2JqCjw8IC9UeXBlIC9QYWdlIC9QYXJlbnQgOCAwIFIgL01lZGlhQm94IFswIDAgNzkyIDYxMl0gL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgMSAwIFIgPj4gPj4gL0NvbnRlbnRzIDQgMCBSID4+CmVuZG9iago4IDAgb2JqCjw8IC9UeXBlIC9QYWdlcyAvS2lkcyBbNSAwIFIgNiAwIFIgNyAwIFJdIC9Db3VudCAzID4+CmVuZG9iago5IDAgb2JqCjw8IC9UeXBlIC9DYXRhbG9nIC9QYWdlcyA4IDAgUiA+PgplbmRvYmoKeHJlZgowIDEwCjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDc5IDAwMDAwIG4gCjAwMDAwMDA2NjMgMDAwMDAgbiAKMDAwMDAwMTI5NyAwMDAwMCBuIAowMDAwMDAxNjc2IDAwMDAwIG4gCjAwMDAwMDE4MDIgMDAwMDAgbiAKMDAwMDAwMTkyOCAwMDAwMCBuIAowMDAwMDAyMDU0IDAwMDAwIG4gCjAwMDAwMDIxMjMgMDAwMDAgbiAKdHJhaWxlcgo8PCAvU2l6ZSAxMCAvUm9vdCA5IDAgUiA+PgpzdGFydHhyZWYKMjE3MgolJUVPRgo=';

/** A mock file's bytes in base64, or null for a file mock mode has no bytes for. */
export function mockFileBase64(id: string): string | null {
  return id === 'f-1' ? ROADMAP_PDF : null;
}

type MockPage = { id: string; sourcePageIndex: number; seq: number; elements: Map<string, StoredElement> };
/** Each file's drawing, made on its first stroke with the page sizes the screen read. */
const files = new Map<string, { id: string; pages: MockPage[] }>();

function documentOf(id: string): DrawingDocument | null {
  const file = files.get(id);
  if (!file) return null;
  return { id: file.id, kind: 'file', pages: file.pages.map((page) => ({ id: page.id, seq: page.seq, elementCount: page.elements.size, sourcePageIndex: page.sourcePageIndex })) };
}

function pageOf(id: string, pageId: string): MockPage {
  const page = files.get(id)?.pages.find((row) => row.id === pageId);
  if (!page) throw new Error('No such page of this file.');
  return page;
}

/** The drawing API for files in mock mode: every write is accepted, and opening again adds pages a longer file has. */
export const mockFileDrawApi: DrawApi = {
  document: async ({ id }) => ({ document: documentOf(id), target: { kind: 'file', id } }),
  open: async ({ id }, sizes) => {
    if (!sizes?.length) throw new Error('A file needs its page sizes.');
    const file = files.get(id) ?? { id: `mock-file-ink-${id}`, pages: [] };
    for (let index = file.pages.length; index < sizes.length; index++) file.pages.push({ id: `${file.id}-p${index}`, sourcePageIndex: index, seq: 0, elements: new Map() });
    files.set(id, file);
    return { document: documentOf(id)!, target: { kind: 'file', id } };
  },
  page: async ({ id }, pageId) => {
    const page = pageOf(id, pageId);
    return { document: documentOf(id)!, page: { id: page.id, seq: page.seq, sourcePageIndex: page.sourcePageIndex }, seq: page.seq, elements: [...page.elements.values()] };
  },
  changes: async ({ id }, pageId) => ({ seq: pageOf(id, pageId).seq, elements: [] }),
  write: async ({ id }, pageId, body) => {
    const page = pageOf(id, pageId);
    for (const element of body.elements) page.elements.set(element.id, element);
    page.seq += 1;
    return { seq: page.seq, wrote: true, accepted: body.elements.map((element) => element.id), superseded: [], refused: [], kept: [] };
  },
};
