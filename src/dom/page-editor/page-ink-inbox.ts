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
}
