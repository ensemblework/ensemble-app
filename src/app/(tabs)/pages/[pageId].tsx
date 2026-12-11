import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import type { PageTarget } from '@/api/hub/pages';
import { PageScreen } from '@/screens/pages/page-screen';

/**
 * `/pages/:id` opens a page of its own; `?kind=task` opens a task's page (its id is the task's), and
 * `?kind=project` a project's page, its notes (its id is the project's).
 * `?focus=title`: a page just made (a board's +, New page): the title is ready to type.
 */
export default function PageRoute() {
  const { pageId, kind, focus } = useLocalSearchParams<{ pageId: string; kind?: string; focus?: string }>();
  const target = useMemo((): PageTarget => ({ kind: kind === 'task' || kind === 'project' ? kind : 'page', id: pageId }), [kind, pageId]);
  return <PageScreen key={`${target.kind}:${target.id}`} target={target} focusTitle={focus === 'title'} />;
}
