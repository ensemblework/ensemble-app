import type { InkElement } from '@/vendor/ink';

/** What native sent, kept for the ink to start from when it mounts after the editor's handle took it. */
export class PageInkInbox {
  private elements: Map<string, InkElement> | null = null;
  reset(list: readonly InkElement[]): void {
    this.elements = new Map(list.map((element) => [element.id, element]));
  }
  apply(list: readonly InkElement[]): void {
    if (this.elements) for (const element of list) this.elements.set(element.id, element);
  }
  drop(ids: readonly string[]): void {
    for (const id of ids) this.elements?.delete(id);
  }
  /** The page's ink so far, or null before it came. */
  current(): InkElement[] | null {
    return this.elements ? [...this.elements.values()] : null;
  }
  /** The ink took it: the web view keeps the page once, in the ink's store. */
  clear(): void {
    this.elements = null;
  }
}

/**
 * The parts of one whole send (`inkLoad`), put together: `add` gives the page once every part of the newest
 * generation has come. An older generation's part (a send overtaken by a newer one) is dropped; the same
 * generation sent again (native heard no answer) is put together again.
 */
export class PageInkParts {
  private generation = 0;
  private received = new Map<number, readonly InkElement[]>();

  add(load: { generation: number; part: number; parts: number; elements: readonly InkElement[] }): { generation: number; elements: InkElement[] } | null {
    if (load.generation < this.generation) return null;
    if (load.generation > this.generation) {
      this.generation = load.generation;
      this.received = new Map();
    }
    this.received.set(load.part, load.elements);
    if (this.received.size < load.parts) return null;
    const elements: InkElement[] = [];
    for (let part = 0; part < load.parts; part += 1) elements.push(...(this.received.get(part) ?? []));
    this.received = new Map();
    return { generation: load.generation, elements };
  }
}
