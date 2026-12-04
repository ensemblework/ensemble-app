import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { mockLabels } from '@/mocks/pages';

import { apiFetch } from '../client';
import { config } from '../config';
import { ENSEMBLE_BOARD_ID } from './pages-tree';

/**
 * Board labels: each board keeps its own list of labels (a name and a colour) that its pages
 * and tasks pick from; items keep only the names. Server: `apps/hub-api/src/routes/labels.ts`
 * and `src/labels/board-labels.ts`; colours from `packages/shared-types/src/labels.ts`.
 */

/** The tag colours (`--tag-<colour>-bg` on the web). */
export const LABEL_COLORS = ['blue', 'green', 'purple', 'orange', 'pink', 'yellow', 'red', 'gray'] as const;
export type LabelColor = (typeof LABEL_COLORS)[number];

export const BoardLabelSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    color: z.string(),
    /** How many of the board's pages, tasks and deliverables have it. */
    count: z.number(),
  })
  .loose();
export type BoardLabel = z.infer<typeof BoardLabelSchema>;

const BoardLabelListSchema = z.object({
  board: z.object({ id: z.string(), title: z.string() }),
  labels: z.array(BoardLabelSchema),
});

export const labelKeys = {
  all: ['labels'] as const,
  board: (boardId: string) => [...labelKeys.all, 'board', boardId] as const,
  item: (kind: 'page' | 'task', id: string) => [...labelKeys.all, kind, id] as const,
};

/** `GET /api/labels?board=<id>`; `ensemble` is the Ensemble board's list. */
export function fetchBoardLabels(boardId: string, signal?: AbortSignal) {
  return apiFetch(`/api/labels?board=${encodeURIComponent(boardId)}`, { schema: BoardLabelListSchema, signal }).then((r) => r.labels);
}

export function useBoardLabels(boardId: string = ENSEMBLE_BOARD_ID) {
  return useQuery({
    queryKey: labelKeys.board(boardId),
    queryFn: ({ signal }) => (config.useMocks ? Promise.resolve(mockLabels) : fetchBoardLabels(boardId, signal)),
  });
}

/** The labels of the board an item is on (`GET /api/labels?page=` or `?task=`), for its label colours. */
export function useItemLabels(item: { kind: 'page' | 'task'; id: string }) {
  return useQuery({
    queryKey: labelKeys.item(item.kind, item.id),
    queryFn: ({ signal }) =>
      config.useMocks
        ? Promise.resolve(mockLabels)
        : apiFetch(`/api/labels?${item.kind}=${encodeURIComponent(item.id)}`, { schema: BoardLabelListSchema, signal }).then((r) => r.labels),
  });
}

const AUTO_LABEL_COLORS: readonly LabelColor[] = ['blue', 'green', 'purple', 'orange', 'pink', 'yellow'];

/** The colour a label has before anyone picks one: the same name gets the same colour everywhere (as on the web). */
export function labelTone(name: string): LabelColor {
  let hash = 0;
  for (const char of name.toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AUTO_LABEL_COLORS[hash % AUTO_LABEL_COLORS.length]!;
}

const isLabelColor = (value: string): value is LabelColor => (LABEL_COLORS as readonly string[]).includes(value);

/** A label's colour from its board's list, or its own colour when the list does not have it. */
export function labelColor(name: string, labels: readonly BoardLabel[] | undefined): LabelColor {
  const key = name.toLowerCase();
  const found = labels?.find((label) => label.name.toLowerCase() === key);
  return found && isLabelColor(found.color) ? found.color : labelTone(name);
}
