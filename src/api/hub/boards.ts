import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { z } from 'zod';

import { mockBoards, mockCustomBoard, mockEnsembleTasks } from '@/mocks/pages';

import { apiFetch } from '../client';
import { config } from '../config';
import { pageKeys } from './pages';
import { taskKeys } from './pages-task';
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
  /** A task's status (the Ensemble board's In progress column holds three). Null on a page. */
  status: string | null;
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
          status: task.status,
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
          status: null,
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

/**
 * The status a task has after a move to an Ensemble board column: it keeps its own when the
 * column already holds it (a waiting or blocked task reordered in In progress stays so), else it
 * takes the column's (as the web board does).
 */
export function ensembleStatusFor(columnId: string, status: string | null): string {
  const column = ENSEMBLE_COLUMNS.find((each) => each.id === columnId);
  if (!column) return columnId;
  return status && (column.statuses as readonly string[]).includes(status) ? status : column.id;
}

/**
 * `to` is the column as the person sees it (a label filter may hide cards); `index` is the card's
 * place among the other cards shown there.
 */
export type MoveCardInput = { card: BoardCard; to: BoardColumnView; index?: number };

/**
 * The whole board with a card moved between the neighbours it was dropped between (cards hidden
 * by a filter keep their places), as the server will order it.
 */
export function movedBoard(view: BoardView, { card, to, index }: MoveCardInput): BoardView {
  const { beforeId, afterId } = moveNeighbours(to, card.id, index);
  const columns = view.columns.map((column) => ({ ...column, cards: column.cards.filter((each) => each.id !== card.id) }));
  const target = columns.find((column) => column.id === to.id);
  if (!target) return view;
  const after = beforeId ? target.cards.findIndex((each) => each.id === beforeId) : -1;
  const before = afterId ? target.cards.findIndex((each) => each.id === afterId) : -1;
  const at = after >= 0 ? after + 1 : before >= 0 ? before : target.cards.length;
  const status = view.id === ENSEMBLE_BOARD_ID ? ensembleStatusFor(to.id, card.status) : card.status;
  target.cards.splice(at, 0, { ...card, status });
  return { ...view, columns };
}

/**
 * The board with one card put back where it was in `before` (between the same neighbours, with
 * its old status), leaving every other change alone: a refused move undoes only itself.
 */
export function restoredCard(view: BoardView, before: BoardView, cardId: string): BoardView {
  for (const column of before.columns) {
    const index = column.cards.findIndex((each) => each.id === cardId);
    if (index < 0) continue;
    const card = column.cards[index]!;
    const beforeId = column.cards[index - 1]?.id ?? null;
    const afterId = column.cards[index + 1]?.id ?? null;
    const columns = view.columns.map((each) => ({ ...each, cards: each.cards.filter((other) => other.id !== cardId) }));
    const target = columns.find((each) => each.id === column.id);
    if (!target) return view;
    const after = beforeId ? target.cards.findIndex((each) => each.id === beforeId) : -1;
    const ahead = afterId ? target.cards.findIndex((each) => each.id === afterId) : -1;
    target.cards.splice(after >= 0 ? after + 1 : ahead >= 0 ? ahead : beforeId ? target.cards.length : 0, 0, card);
    return { ...view, columns };
  }
  return view;
}

/**
 * Moves a card to another column (or another place in its own). On the Ensemble board the
 * column is the task's status; on a custom board it is the page's column. The board shows the
 * move at once; if the server refuses, that card goes back and `onError` says why.
 */
export function useMoveCard(boardId: string, { onError }: { onError?: (error: Error) => void } = {}) {
  const client = useQueryClient();
  const key = useMemo(() => boardKeys.detail(boardId), [boardId]);
  const mutation = useMutation({
    mutationFn: async ({ card, to, index }: MoveCardInput & { before?: BoardView }) => {
      if (config.useMocks) return;
      const neighbours = moveNeighbours(to, card.id, index);
      if (boardId === ENSEMBLE_BOARD_ID) {
        await apiFetch(`/api/tasks/${encodeURIComponent(card.id)}/move`, { method: 'POST', body: { status: ensembleStatusFor(to.id, card.status), ...neighbours } });
      } else {
        await apiFetch(`/api/pages/${card.kind}/${encodeURIComponent(card.id)}/board`, {
          method: 'PUT',
          body: { boardId, columnId: to.id, ...neighbours },
        });
      }
    },
    // Here rather than per call: every refused move is undone and reported, also when another
    // move started since.
    onError: (error, { card, before }) => {
      if (before) client.setQueryData<BoardView>(key, (view) => (view ? restoredCard(view, before, card.id) : view));
      onError?.(error);
    },
    onSettled: () => {
      if (config.useMocks) return;
      void client.invalidateQueries({ queryKey: key });
      void client.invalidateQueries({ queryKey: pageKeys.directories() });
      void client.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
  const { mutate } = mutation;

  // The board changes in the same tick as the drop.
  const move = useCallback(
    (input: MoveCardInput) => {
      void client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<BoardView>(key);
      if (before) client.setQueryData(key, movedBoard(before, input));
      mutate({ ...input, before });
    },
    [client, mutate, key],
  );
  return { move, isPending: mutation.isPending };
}

const CreatedTaskSchema = z.object({ task: z.object({ id: z.string() }).loose() });
const CreatedBoardPageSchema = z.object({ page: BoardPageSchema });
const CreatedBoardSchema = z.object({ board: BoardSchema });

/** A new card to make: in which column, and its title (the board's + asks for one first). */
export type NewCard = { column: BoardColumnView; title: string };

/**
 * The board's + button: a new, named card in a column. On the Ensemble board it is a task with
 * that status (`POST /api/tasks`); on a custom board a page in that column
 * (`POST /api/boards/:id/pages`, which makes it Untitled, then `PATCH /api/pages/:id {title}`).
 * The card shows at the bottom of its column at once.
 */
export function useCreateCard(boardId: string) {
  const client = useQueryClient();
  const key = boardKeys.detail(boardId);
  return useMutation({
    /** `titled` false: the card was made but its title did not save (it is Untitled). */
    mutationFn: async ({ column, title }: NewCard): Promise<{ id: string; kind: 'page' | 'task'; titled: boolean }> => {
      if (config.useMocks) return { id: `new-${Date.now().toString(36)}`, kind: boardId === ENSEMBLE_BOARD_ID ? 'task' : 'page', titled: true };
      if (boardId === ENSEMBLE_BOARD_ID) {
        const { task } = await apiFetch('/api/tasks', { method: 'POST', body: { title, status: column.id, sourceKind: 'manual' }, schema: CreatedTaskSchema });
        return { id: task.id, kind: 'task', titled: true };
      }
      // The board's route makes it Untitled (server change S12 would take the title at once).
      const { page } = await apiFetch(`/api/boards/${encodeURIComponent(boardId)}/pages`, { method: 'POST', body: { columnId: column.id, kind: 'page' }, schema: CreatedBoardPageSchema });
      const path = page.kind === 'task' ? `/api/tasks/${encodeURIComponent(page.id)}` : `/api/pages/${encodeURIComponent(page.id)}`;
      const titled = await apiFetch(path, { method: 'PATCH', body: { title } }).then(
        () => true,
        () => false,
      );
      return { id: page.id, kind: page.kind, titled };
    },
    onSuccess: (card, { column, title }) => {
      const status = boardId === ENSEMBLE_BOARD_ID ? column.id : null;
      const made: BoardCard = { id: card.id, kind: card.kind, title: card.titled ? title : 'Untitled', label: null, status, owner: null, assignee: null, due: null, updatedAt: new Date().toISOString() };
      client.setQueryData<BoardView>(key, (view) =>
        view ? { ...view, columns: view.columns.map((each) => (each.id === column.id ? { ...each, cards: [...each.cards.filter((other) => other.id !== card.id), made] } : each)) } : view,
      );
    },
    onSettled: () => {
      if (config.useMocks) return;
      void client.invalidateQueries({ queryKey: key });
      void client.invalidateQueries({ queryKey: pageKeys.directories() });
      void client.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}

/** A card leaves the board at once (dropped on the bin); the caller deletes it. */
export function withoutCard(view: BoardView, cardId: string): BoardView {
  return { ...view, columns: view.columns.map((column) => ({ ...column, cards: column.cards.filter((card) => card.id !== cardId) })) };
}

/** The columns a new board starts with, as the web's New board (and `hub_create_board`). */
export const DEFAULT_BOARD_COLUMNS: readonly { name: string; color: string }[] = [
  { name: 'To do', color: 'gray' },
  { name: 'In progress', color: 'blue' },
  { name: 'Done', color: 'green' },
];

/** A random v4 UUID: the server wants one per column. */
export function newUuid(): string {
  const native = globalThis.crypto?.randomUUID?.();
  if (native) return native;
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16));
  hex[12] = '4';
  hex[16] = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  const s = hex.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

/** `POST /api/boards {title, columns}`: a new board with To do, In progress and Done. */
export function useCreateBoard() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (title: string): Promise<Board> => {
      const columns = DEFAULT_BOARD_COLUMNS.map((column) => ({ id: newUuid(), ...column }));
      if (config.useMocks) return { id: newUuid(), title, revision: 1, columns, pageCount: 0, updatedAt: new Date().toISOString() };
      const { board } = await apiFetch('/api/boards', { method: 'POST', body: { title, description: '', columns }, schema: CreatedBoardSchema });
      return board;
    },
    onSuccess: (board) => {
      client.setQueryData<Board[]>(boardKeys.list(), (list) => (list ? [...list, board] : list));
      if (config.useMocks) client.setQueryData<BoardView>(boardKeys.detail(board.id), customBoardView(board, []));
    },
    onSettled: () => {
      if (!config.useMocks) void client.invalidateQueries({ queryKey: boardKeys.list() });
    },
  });
}

/** `PATCH /api/boards/:id {revision, title}`: renames a custom board. */
export function useRenameBoard() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ board, title }: { board: Board; title: string }) => {
      if (config.useMocks) return;
      await apiFetch(`/api/boards/${encodeURIComponent(board.id)}`, { method: 'PATCH', body: { revision: board.revision, title } });
    },
    onMutate: ({ board, title }) => {
      const list = client.getQueryData<Board[]>(boardKeys.list());
      client.setQueryData<Board[]>(boardKeys.list(), (rows) => rows?.map((row) => (row.id === board.id ? { ...row, title } : row)));
      client.setQueryData<BoardView>(boardKeys.detail(board.id), (view) => (view ? { ...view, title } : view));
      return { list };
    },
    onError: (_error, { board }, saved) => {
      client.setQueryData(boardKeys.list(), saved?.list);
      void client.invalidateQueries({ queryKey: boardKeys.detail(board.id) });
    },
    onSettled: () => {
      if (config.useMocks) return;
      void client.invalidateQueries({ queryKey: boardKeys.all });
      void client.invalidateQueries({ queryKey: pageKeys.directories() });
    },
  });
}

/**
 * `DELETE /api/boards/:id`: the board goes for good (it has no Trash); the pages on it stay in
 * Pages, on no board.
 */
export function useDeleteBoard() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (boardId: string) => {
      if (config.useMocks) return;
      await apiFetch(`/api/boards/${encodeURIComponent(boardId)}`, { method: 'DELETE' });
    },
    onSuccess: (_result, boardId) => {
      client.setQueryData<Board[]>(boardKeys.list(), (rows) => rows?.filter((row) => row.id !== boardId));
    },
    // Not the deleted board itself: a screen still leaving it must not refetch it into an error.
    onSettled: (_result, _error, boardId) => {
      if (config.useMocks) return;
      void client.invalidateQueries({ queryKey: boardKeys.list() });
      void client.invalidateQueries({ queryKey: [...boardKeys.all, 'detail'], predicate: (query) => query.queryKey[2] !== boardId });
      void client.invalidateQueries({ queryKey: pageKeys.directories() });
    },
  });
}
