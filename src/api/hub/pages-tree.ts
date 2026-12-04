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

const byTitle = (a: PageTreeNode, b: PageTreeNode) =>
  a.page.title.localeCompare(b.page.title, undefined, { sensitivity: 'base', numeric: true }) || a.page.id.localeCompare(b.page.id);

function sortNodes(nodes: PageTreeNode[]): number {
  nodes.sort(byTitle);
  let total = 0;
  for (const node of nodes) {
    node.count = sortNodes(node.children);
    total += 1 + node.count;
  }
  return total;
}

export function buildPageTree(pages: readonly DirectoryPage[]): PageTree {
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

  for (const group of groups.values()) group.count = sortNodes(group.nodes);
  const independentCount = sortNodes(independent);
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
