import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockBoards, mockCustomBoard, mockEnsembleTasks } from '@/mocks/pages';

import { apiFetch } from '../client';
import { config } from '../config';
import { pageKeys } from './pages';
import { ENSEMBLE_BOARD_ID } from './pages-tree';

/**
 * Boards: the Ensemble board (tasks by status) and the custom boards (pages and task pages in
 * columns), shown the same way (design/05-pages-and-boards/03-board.png), and moving a card.
 * Server, in ensemblework/ensemble: `apps/hub-api/src/routes/page-boards.ts` and
 * `src/pages/boards.ts` (custom boards), `routes/tasks.ts` (`GET /api/tasks?board=default`) and
 * `routes/board.ts` (`POST /api/tasks/:id/move`) for the Ensemble board.
 */

export const BoardColumnSchema = z.object({ id: z.string(), name: z.string(), color: z.string() }).loose();

/** A custom board (`GET /api/boards`, `GET /api/boards/:id`). */
export const BoardSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    revision: z.number(),
    columns: z.array(BoardColumnSchema),
    pageCount: z.number(),
    updatedAt: z.string(),
  })
  .loose();
export type Board = z.infer<typeof BoardSchema>;

/** A page or task page on a custom board. A task page's id is its task's id. */
export const BoardPageSchema = z
  .object({
    id: z.string(),
    kind: z.enum(['page', 'task']),
    title: z.string(),
    columnId: z.string().nullable(),
    boardOrder: z.number(),
    /** A note's own labels. A task page's labels are on its task. */
    labels: z.array(z.string()).optional(),
    updatedAt: z.string(),
  })
  .loose();
export type BoardPage = z.infer<typeof BoardPageSchema>;

/** A task on the Ensemble board (`GET /api/tasks?board=default`): the fields a card shows. */
export const BoardTaskSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    status: z.string(),
    boardOrder: z.number(),
    labels: z.array(z.string()),
    owner: z.string(),
    priority: z.string(),
    due: z.string().nullable(),
    updatedAt: z.string(),
    /** With owner `node`: the node or crew it is with. */
    nodeAssignee: z.object({ name: z.string() }).loose().nullable().optional(),
  })
  .loose();
export type BoardTask = z.infer<typeof BoardTaskSchema>;

const BoardListSchema = z.object({ boards: z.array(BoardSchema) });
const BoardWithPagesSchema = z.object({ board: BoardSchema, pages: z.array(BoardPageSchema) });
const TaskListSchema = z.object({ tasks: z.array(BoardTaskSchema) });

/** One card. Cards show exactly one tag (`label`); the rest is on the page. */
export type BoardCard = {
  id: string;
  kind: 'page' | 'task';
  title: string;
  label: string | null;
  owner: string | null;
  /** The node or crew a task is with (owner `node`). */
  assignee: string | null;
  due: string | null;
  updatedAt: string;
};

export type BoardColumnView = { id: string; name: string; color: string | null; cards: BoardCard[] };
export type BoardView = { id: string; title: string; columns: BoardColumnView[] };

/** The Ensemble board's columns, as on the web (apps/hub-web/components/board/board.tsx). */
export const ENSEMBLE_COLUMNS = [
  { id: 'proposed', name: 'Proposed', statuses: ['proposed'] },
  { id: 'todo', name: 'To do', statuses: ['todo'] },
  { id: 'in_progress', name: 'In progress', statuses: ['in_progress', 'waiting_approval', 'blocked'] },
  { id: 'done', name: 'Done', statuses: ['done'] },
] as const;
export const ENSEMBLE_BOARD_TITLE = 'Ensemble board';

const byOrder = <T extends { boardOrder: number; id: string }>(a: T, b: T) => a.boardOrder - b.boardOrder || a.id.localeCompare(b.id);

export function ensembleBoardView(tasks: readonly BoardTask[]): BoardView {
  const columns = ENSEMBLE_COLUMNS.map((column) => ({
    id: column.id,
    name: column.name,
    color: null,
    cards: tasks
      .filter((task) => (column.statuses as readonly string[]).includes(task.status))
      .sort(byOrder)
      .map(
        (task): BoardCard => ({
          id: task.id,
          kind: 'task',
          title: task.title || 'Untitled',
          label: task.labels[0] ?? null,
          owner: task.owner,
          assignee: task.nodeAssignee?.name ?? null,
          due: task.due,
          updatedAt: task.updatedAt,
        }),
      ),
  }));
  return { id: ENSEMBLE_BOARD_ID, title: ENSEMBLE_BOARD_TITLE, columns };
}

export function customBoardView(board: Board, pages: readonly BoardPage[]): BoardView {
  const columns = board.columns.map((column) => ({
    id: column.id,
    name: column.name,
    color: column.color,
    cards: pages
      .filter((page) => page.columnId === column.id)
      .sort(byOrder)
      .map(
        (page): BoardCard => ({
          id: page.id,
          kind: page.kind,
          title: page.title || 'Untitled',
          label: page.labels?.[0] ?? null,
          owner: null,
          assignee: null,
          due: null,
          updatedAt: page.updatedAt,
        }),
      ),
  }));
  return { id: board.id, title: board.title, columns };
}

export const boardKeys = {
  all: ['boards'] as const,
  list: () => [...boardKeys.all, 'list'] as const,
  detail: (id: string) => [...boardKeys.all, 'detail', id] as const,
};

export function fetchBoards(signal?: AbortSignal) {
  return apiFetch('/api/boards', { schema: BoardListSchema, signal }).then((r) => r.boards);
}

export async function fetchBoardView(id: string, signal?: AbortSignal): Promise<BoardView> {
  if (id === ENSEMBLE_BOARD_ID) {
    const { tasks } = await apiFetch('/api/tasks?board=default', { schema: TaskListSchema, signal });
    return ensembleBoardView(tasks);
  }
  const { board, pages } = await apiFetch(`/api/boards/${encodeURIComponent(id)}`, { schema: BoardWithPagesSchema, signal });
  return customBoardView(board, pages);
}

/** The custom boards, for the board switcher (the Ensemble board is always there too). */
export function useBoards() {
  return useQuery({
    queryKey: boardKeys.list(),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockBoards) : fetchBoards(signal)),
  });
}

/** A board's columns and cards; `ensemble` is the Ensemble board. */
export function useBoard(id: string) {
  return useQuery({
    queryKey: boardKeys.detail(id),
    queryFn: ({ signal }) => {
      if (!config.useMocks) return fetchBoardView(id, signal);
      return Promise.resolve(id === ENSEMBLE_BOARD_ID ? ensembleBoardView(mockEnsembleTasks) : customBoardView(mockCustomBoard.board, mockCustomBoard.pages));
    },
  });
}

/**
 * The cards a moved card lands between. `index` is its place in the target column, counted
 * without the card itself; left out, it goes to the bottom. The server puts it between them.
 */
export function moveNeighbours(column: BoardColumnView, cardId: string, index?: number) {
  const others = column.cards.filter((card) => card.id !== cardId);
  const at = Math.max(0, Math.min(index ?? others.length, others.length));
  return { beforeId: others[at - 1]?.id ?? null, afterId: others[at]?.id ?? null };
}

export type MoveCardInput = { card: BoardCard; to: BoardColumnView; index?: number };

/**
 * Moves a card to another column (or another place in its own). On the Ensemble board the
 * column is the task's status; on a custom board it is the page's column.
 */
export function useMoveCard(boardId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ card, to, index }: MoveCardInput) => {
      if (config.useMocks) return;
      const neighbours = moveNeighbours(to, card.id, index);
      if (boardId === ENSEMBLE_BOARD_ID) {
        await apiFetch(`/api/tasks/${encodeURIComponent(card.id)}/move`, { method: 'POST', body: { status: to.id, ...neighbours } });
      } else {
        await apiFetch(`/api/pages/${card.kind}/${encodeURIComponent(card.id)}/board`, {
          method: 'PUT',
          body: { boardId, columnId: to.id, ...neighbours },
        });
      }
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: boardKeys.detail(boardId) });
      void client.invalidateQueries({ queryKey: pageKeys.directories() });
    },
  });
}
