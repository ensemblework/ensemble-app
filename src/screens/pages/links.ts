import type { Href } from 'expo-router';

import type { PageTarget } from '@/api/hub/pages';

/** A page's route: `/pages/:id`, with `kind=task` for a task's page and `kind=project` for a project's. */
export function pageHref(target: PageTarget): Href {
  return target.kind === 'page'
    ? { pathname: '/pages/[pageId]', params: { pageId: target.id } }
    : { pathname: '/pages/[pageId]', params: { pageId: target.id, kind: target.kind } };
}

/** What `/pages/:id` opens (`pageHref` read back): `?kind=task` a task's page, `?kind=project` a project's, `?kind=meeting` a meeting's notes; anything else a page. */
export function pageTargetOf(id: string, kind?: string): PageTarget {
  return { kind: kind === 'task' || kind === 'project' || kind === 'meeting' ? kind : 'page', id };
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

/** A whiteboard: its canvas (Excalidraw in a DOM component). */
export function whiteboardHref(whiteboardId: string): Href {
  return { pathname: '/pages/whiteboard/[whiteboardId]', params: { whiteboardId } };
}

/**
 * Whether deleting `goneId` takes away the detail open beside the Pages list
 * on an iPad (`openPath`, e.g. `/pages/p1` or `/pages/board/b1`): it is that
 * page, board or project, or a page inside it.
 */
export function openDetailGoes(openPath: string | null, goneId: string, parentOf: (id: string) => string | null | undefined): boolean {
  const openId = openPath?.split('/').pop();
  if (!openId) return false;
  const seen = new Set<string>();
  for (let id: string | null | undefined = decodeURIComponent(openId); id && !seen.has(id); id = parentOf(id)) {
    if (id === goneId) return true;
    seen.add(id);
  }
  return false;
}
