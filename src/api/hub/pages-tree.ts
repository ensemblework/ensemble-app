import type { DirectoryPage } from './pages';

/**
 * The Pages tab's tree (design/05-pages-and-boards/01-pages-list.png): pages on a board are
 * grouped under it (the Ensemble board first, then the others by name), independent pages after,
 * and every page sits under its parent page. Grouping follows the web's Pages list
 * (`groupBoardPages` in apps/hub-web/lib/page-boards.ts).
 */

export type PageTreeNode = {
  page: DirectoryPage;
  children: PageTreeNode[];
  /** Pages under this one, at every depth. */
  count: number;
};

export type PageTreeGroup = {
  board: { id: string; title: string };
  nodes: PageTreeNode[];
  /** Pages in the group, nested ones included. */
  count: number;
};

export type PageTree = {
  boards: PageTreeGroup[];
  independent: PageTreeNode[];
  /** Every page in the workspace. */
  total: number;
};

/** The id of the Ensemble board, where task pages and pages on no custom board sit. */
export const ENSEMBLE_BOARD_ID = 'ensemble';

/** How pages are ordered among their siblings, as the web's Pages list sorts (`PAGE_SORTS`). */
export type PageSort = 'title' | 'edited' | 'created';

export const PAGE_SORTS: readonly { id: PageSort; label: string }[] = [
  { id: 'title', label: 'Title A to Z' },
  { id: 'edited', label: 'Last edited' },
  { id: 'created', label: 'Created' },
];

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

function time(value: unknown): number {
  const parsed = typeof value === 'string' ? Date.parse(value) : Number.NaN;
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** When a page was made: the directory sends `createdAt` (not in the schema, which keeps it loose). */
export function createdAtOf(page: DirectoryPage): string {
  const created = (page as { createdAt?: unknown }).createdAt;
  return typeof created === 'string' ? created : page.updatedAt;
}

export function comparePages(sort: PageSort) {
  return (a: DirectoryPage, b: DirectoryPage): number => {
    if (sort === 'edited') return time(b.updatedAt) - time(a.updatedAt) || a.id.localeCompare(b.id);
    if (sort === 'created') return time(createdAtOf(b)) - time(createdAtOf(a)) || a.id.localeCompare(b.id);
    return collator.compare(a.title || 'Untitled', b.title || 'Untitled') || a.id.localeCompare(b.id);
  };
}

function sortNodes(nodes: PageTreeNode[], compare: (a: DirectoryPage, b: DirectoryPage) => number): number {
  nodes.sort((a, b) => compare(a.page, b.page));
  let total = 0;
  for (const node of nodes) {
    node.count = sortNodes(node.children, compare);
    total += 1 + node.count;
  }
  return total;
}

export function buildPageTree(pages: readonly DirectoryPage[], sort: PageSort = 'title'): PageTree {
  const compare = comparePages(sort);
  const nodes = new Map<string, PageTreeNode>();
  for (const page of pages) if (!nodes.has(page.id)) nodes.set(page.id, { page, children: [], count: 0 });

  // A page whose parent is not in the list (in Trash, or a task's page shown elsewhere), or whose
  // parents loop back to it, is a top-level page.
  const parentOf = (node: PageTreeNode): PageTreeNode | null => {
    const parentId = node.page.parentId;
    if (!parentId || parentId === node.page.id) return null;
    const parent = nodes.get(parentId);
    if (!parent) return null;
    const seen = new Set([node.page.id]);
    for (let up: PageTreeNode | undefined = parent; up; up = up.page.parentId ? nodes.get(up.page.parentId) : undefined) {
      if (seen.has(up.page.id)) return null;
      seen.add(up.page.id);
    }
    return parent;
  };

  const roots: PageTreeNode[] = [];
  for (const node of nodes.values()) {
    const parent = parentOf(node);
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  const groups = new Map<string, PageTreeGroup>();
  const independent: PageTreeNode[] = [];
  for (const node of roots) {
    const board = node.page.board;
    if (!board) {
      independent.push(node);
      continue;
    }
    let group = groups.get(board.id);
    if (!group) {
      group = { board, nodes: [], count: 0 };
      groups.set(board.id, group);
    }
    group.nodes.push(node);
  }

  for (const group of groups.values()) group.count = sortNodes(group.nodes, compare);
  const independentCount = sortNodes(independent, compare);
  const boards = [...groups.values()].sort((a, b) =>
    a.board.id === ENSEMBLE_BOARD_ID ? -1 : b.board.id === ENSEMBLE_BOARD_ID ? 1 : a.board.title.localeCompare(b.board.title),
  );
  return { boards, independent, total: boards.reduce((sum, group) => sum + group.count, independentCount) };
}

/** Rows to draw for a tree, depth first, skipping the children of collapsed pages. */
export type PageTreeRow = { node: PageTreeNode; depth: number; expanded: boolean };

export function visibleRows(nodes: readonly PageTreeNode[], expanded: ReadonlySet<string>, depth = 0, out: PageTreeRow[] = []): PageTreeRow[] {
  for (const node of nodes) {
    const open = node.children.length > 0 && expanded.has(node.page.id);
    out.push({ node, depth, expanded: open });
    if (open) visibleRows(node.children, expanded, depth + 1, out);
  }
  return out;
}

/** A page and every page under it, at every depth, from the tree. Null when it is not there. */
export function findNode(tree: PageTree, id: string): PageTreeNode | null {
  const walk = (nodes: readonly PageTreeNode[]): PageTreeNode | null => {
    for (const node of nodes) {
      if (node.page.id === id) return node;
      const found = walk(node.children);
      if (found) return found;
    }
    return null;
  };
  for (const group of tree.boards) {
    const found = walk(group.nodes);
    if (found) return found;
  }
  return walk(tree.independent);
}

/** The pages above a page, from the top down (its folder trail), stopping at a loop. */
export function ancestorsOf(pages: readonly DirectoryPage[], id: string): DirectoryPage[] {
  const byId = new Map(pages.map((page) => [page.id, page]));
  const trail: DirectoryPage[] = [];
  const seen = new Set([id]);
  let parent = byId.get(id)?.parentId ? byId.get(byId.get(id)!.parentId!) : undefined;
  while (parent && !seen.has(parent.id)) {
    trail.unshift(parent);
    seen.add(parent.id);
    parent = parent.parentId ? byId.get(parent.parentId) : undefined;
  }
  return trail;
}

/** Every page under a page, at every depth (a delete takes them to Trash too). */
export function descendantIds(pages: readonly DirectoryPage[], id: string): Set<string> {
  const children = new Map<string, string[]>();
  for (const page of pages) if (page.parentId) children.set(page.parentId, [...(children.get(page.parentId) ?? []), page.id]);
  const found = new Set<string>();
  const stack = [...(children.get(id) ?? [])];
  while (stack.length) {
    const next = stack.pop()!;
    if (next === id || found.has(next)) continue;
    found.add(next);
    stack.push(...(children.get(next) ?? []));
  }
  return found;
}

/**
 * How deep pages may nest: a page and three levels inside it (`assertNestingFits` in hub-api's
 * pages store, which counts the pages a moved page carries).
 */
export const MAX_PAGE_DEPTH = 4;

/** Levels a page takes up with the pages it carries: 1 for a page with nothing inside. */
export function subtreeLevels(pages: readonly DirectoryPage[], id: string): number {
  const children = new Map<string, string[]>();
  for (const page of pages) if (page.parentId) children.set(page.parentId, [...(children.get(page.parentId) ?? []), page.id]);
  const levels = (at: string, seen: Set<string>): number => {
    let deepest = 0;
    for (const child of children.get(at) ?? []) {
      if (seen.has(child)) continue;
      deepest = Math.max(deepest, levels(child, new Set([...seen, child])));
    }
    return 1 + deepest;
  };
  return levels(id, new Set([id]));
}

export type MoveTarget = { page: DirectoryPage; depth: number; current: boolean };

/**
 * Where a page of its own can move: under another page of its own, in tree order with its depth,
 * leaving out the page itself, the pages inside it (no loops), task pages (a page moved into a
 * task's page would show at the top level here, as the directory names its parent by the page's
 * row) and pages too deep to take it with what it carries. `current` marks where it is now.
 */
export function moveTargets(pages: readonly DirectoryPage[], id: string): MoveTarget[] {
  const moving = pages.find((page) => page.id === id);
  if (!moving || moving.kind !== 'page') return [];
  const inside = descendantIds(pages, id);
  const carried = subtreeLevels(pages, id);
  const standalone = pages.filter((page) => page.kind === 'page');
  const tree = buildPageTree(standalone);
  const out: MoveTarget[] = [];
  const walk = (nodes: readonly PageTreeNode[], depth: number) => {
    for (const node of nodes) {
      if (node.page.id === id || inside.has(node.page.id)) continue;
      // The moved page sits one level under this one, with what it carries below it.
      if (depth + 1 + carried <= MAX_PAGE_DEPTH) out.push({ page: node.page, depth, current: moving.parentId === node.page.id });
      walk(node.children, depth + 1);
    }
  };
  // A page whose parent is not listed (inside a task's page, server change S7) is at least one
  // level down already.
  const fromTop = (nodes: readonly PageTreeNode[]) => {
    for (const node of nodes) walk([node], node.page.parentId ? 1 : 0);
  };
  for (const group of tree.boards) fromTop(group.nodes);
  fromTop(tree.independent);
  return out;
}

/** Something the Pages search found: a page, a board or a project. */
export type StructureHit =
  | { kind: 'page'; page: DirectoryPage; trail: string }
  | { kind: 'board'; id: string; title: string }
  | { kind: 'project'; id: string; title: string; summary: string };

/**
 * The Pages search: pages whose title matches first (with the pages they sit in), then pages the
 * server found by their text, then boards and projects by name. Case-insensitive.
 */
export function searchStructure(
  query: string,
  pages: readonly DirectoryPage[],
  textHits: readonly DirectoryPage[],
  boards: readonly { id: string; title: string }[],
  projects: readonly { id: string; name: string; summary: string }[],
): StructureHit[] {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return [];
  const matches = (text: string) => text.toLowerCase().includes(wanted);
  const trail = (page: DirectoryPage) => ancestorsOf(pages, page.id).map((each) => each.title || 'Untitled').join(' / ');
  const byTitle = pages.filter((page) => matches(page.title || 'Untitled')).sort(comparePages('edited'));
  const seen = new Set(byTitle.map((page) => page.id));
  const byText: DirectoryPage[] = [];
  for (const page of textHits) {
    if (seen.has(page.id)) continue;
    seen.add(page.id);
    byText.push(page);
  }
  return [
    ...[...byTitle, ...byText].map((page): StructureHit => ({ kind: 'page', page, trail: trail(page) })),
    ...boards.filter((board) => matches(board.title)).map((board): StructureHit => ({ kind: 'board', id: board.id, title: board.title })),
    ...projects.filter((project) => matches(project.name) || matches(project.summary)).map((project): StructureHit => ({ kind: 'project', id: project.id, title: project.name, summary: project.summary })),
  ];
}
