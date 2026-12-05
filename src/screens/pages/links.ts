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

/** A page opened as a folder: the pages inside it, one level at a time. */
export function folderHref(pageId: string): Href {
  return { pathname: '/pages/folder/[pageId]', params: { pageId } };
}

/** A project: its tasks (each with its page) and deliverables. */
export function projectHref(projectId: string): Href {
  return { pathname: '/pages/project/[projectId]', params: { projectId } };
}
