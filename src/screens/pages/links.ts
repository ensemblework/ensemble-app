import type { Href } from 'expo-router';

import type { PageTarget } from '@/api/hub/pages';

/** A page's route: `/pages/:id`, with `kind=task` for a task's page. */
export function pageHref(target: PageTarget): Href {
  return target.kind === 'task'
    ? { pathname: '/pages/[pageId]', params: { pageId: target.id, kind: 'task' } }
    : { pathname: '/pages/[pageId]', params: { pageId: target.id } };
}

/** A board's route; `ensemble` is the Ensemble board. */
export function boardHref(boardId: string): Href {
  return { pathname: '/pages/board/[boardId]', params: { boardId } };
}
