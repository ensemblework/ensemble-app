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
 * generation has come, with `fresh` when it is the first of its ask to complete (the ink starts from it). A later
 * generation of an ask already taken (native's resend crossing a slow answer) completes with `fresh` false: it is
 * acknowledged, and the ink keeps its undo and any stroke made since. An older generation's part (a send
 * overtaken by a newer one) is dropped.
 */
export class PageInkParts {
  private generation = 0;
  private received = new Map<number, readonly InkElement[]>();
  private taken: number | null = null;

  add(load: { ask: number; generation: number; part: number; parts: number; elements: readonly InkElement[] }): { generation: number; fresh: boolean; elements: InkElement[] } | null {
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
    const fresh = this.taken !== load.ask;
    this.taken = load.ask;
    return { generation: load.generation, fresh, elements };
  }
}
